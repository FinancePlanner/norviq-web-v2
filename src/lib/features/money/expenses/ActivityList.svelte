<script lang="ts">
	// The month's latest expenses, with a search and a pillar filter over them.
	import { Field, SelectField } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import RowAction from './RowAction.svelte';
	import type { ActivityItemVM, PlannerViewModel } from './vm.js';

	let { vm, onedit }: { vm: PlannerViewModel; onedit: (item: ActivityItemVM) => void } = $props();

	let q = $state('');
	let pillar = $state('');

	// The list holds the latest ones only, and the search looks no further.
	const searchLabel = $derived(
		vm.activityCut ? t('Search the latest %d', vm.activity.length) : t('Search spending log')
	);
	const pillars = $derived([...new Set(vm.pillars.map((p) => p.label))]);
	// Another month can lack the chosen pillar.
	$effect.pre(() => {
		if (pillar && !pillars.includes(pillar)) pillar = '';
	});
	const rows = $derived(
		vm.activity.filter(
			(item) =>
				(!q || item.title.toLowerCase().includes(q.toLowerCase())) &&
				(!pillar || pillar === item.pillar)
		)
	);
</script>

<section>
	<vigil.PanelHeader
		title={t('Recent activity')}
		desc={vm.activityCut ? t('The latest %d of the month', vm.activity.length) : ''}
	>
		{#snippet trailing()}
			{#if vm.activity.length > 0}
				<HeadAction href="/dashboard/activity">{t('All activity')}</HeadAction>
			{/if}
		{/snippet}
	</vigil.PanelHeader>
	{#if vm.activityFailed}
		<p class="text-subhead text-muted-foreground">{t('Could not load recent activity.')}</p>
	{:else if vm.activity.length === 0}
		<p class="text-subhead text-muted-foreground">
			{t('Nothing logged in %@', vm.monthLabel)}. {t(
				'Record a purchase, or use the month arrows to see other months.'
			)}
		</p>
	{:else}
		<div class="mb-3 grid grid-cols-[minmax(0,1fr)_minmax(0,10rem)] gap-2">
			<Field type="search" placeholder={searchLabel} bind:value={q} aria-label={searchLabel} />
			<SelectField
				bind:value={pillar}
				aria-label={t('Filter spending pillar')}
				options={[
					{ value: '', label: t('All pillars') },
					...pillars.map((label) => ({ value: label, label: tLabel(label) }))
				]}
			/>
		</div>
		{#if rows.length === 0}
			<p class="text-subhead text-muted-foreground">{t('No expense here matches.')}</p>
		{/if}
		<ul>
			{#each rows as item (item.id)}
				<li class="flex items-center gap-2 border-t border-border py-3 text-subhead">
					<div class="min-w-0 flex-1">
						<p class="font-medium wrap-anywhere">{item.title}</p>
						<p class="text-footnote text-muted-foreground">{tLabel(item.pillar)}</p>
					</div>
					<div class="shrink-0 text-right tabular-nums">
						<p class="font-medium">{item.amount}</p>
						<p class="text-footnote text-muted-foreground">{tLabel(item.date)}</p>
					</div>
					<RowAction aria-label={t('Edit %@', item.title)} onclick={() => onedit(item)}
						>{t('Edit')}</RowAction
					>
				</li>
			{/each}
		</ul>
	{/if}
</section>
