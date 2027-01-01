<script lang="ts">
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import RowAction from './RowAction.svelte';
	import type { PlannerViewModel } from './vm.js';

	let {
		vm,
		onadd,
		onedit
	}: { vm: PlannerViewModel; onadd: () => void; onedit: (id: string) => void } = $props();
</script>

<section>
	<vigil.PanelHeader title={t('Plan items')}>
		{#snippet trailing()}
			<HeadAction onclick={onadd}>{t('Add item')}</HeadAction>
		{/snippet}
	</vigil.PanelHeader>
	{#if vm.planItemsFailed}
		<p class="text-subhead text-muted-foreground">{t('Could not load plan items.')}</p>
	{:else if vm.planItems.length === 0}
		<p class="text-subhead text-muted-foreground">
			{t('No plan items yet. Add rent, subscriptions, or savings targets.')}
		</p>
	{:else}
		<ul>
			{#each vm.planItems as item (item.id)}
				<li class="flex items-center gap-2 border-t border-border py-3 text-subhead">
					<div class="min-w-0 flex-1">
						<p class="font-medium wrap-anywhere">{item.title}</p>
						<p class="text-footnote text-muted-foreground">{tLabel(item.pillar)}</p>
					</div>
					<p class="shrink-0 font-medium tabular-nums">{item.planned}</p>
					<RowAction aria-label={t('Edit %@', item.title)} onclick={() => onedit(item.id)}
						>{t('Edit')}</RowAction
					>
				</li>
			{/each}
		</ul>
	{/if}
	{#if vm.isPro && vm.hasSnapshot}
		<a
			class="inline-flex min-h-11 items-center text-subhead font-semibold underline md:min-h-8"
			href={'/expenses/bulk?month=' + vm.monthQuery}>{t('Bulk edit')}</a
		>
	{/if}
</section>
