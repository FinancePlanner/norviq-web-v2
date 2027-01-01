<script lang="ts">
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import RowAction from './RowAction.svelte';
	import type { RecurringTemplateVM } from './vm.js';

	let {
		recurring,
		failed,
		isPro,
		onadd,
		onlog,
		onedit
	}: {
		recurring: RecurringTemplateVM[];
		failed: boolean;
		isPro: boolean;
		onadd: () => void;
		onlog: (id: string) => void;
		onedit: (id: string) => void;
	} = $props();
</script>

<section id="expenses-recurring-body">
	<vigil.PanelHeader
		title={t('Recurring')}
		desc={t('Templates for rent, subscriptions, and other repeat spend.')}
	>
		{#snippet trailing()}
			<HeadAction onclick={onadd}>
				{t('Add recurring')}
				{#if !isPro}<span class="stock-pro-badge !ml-0">Pro</span>{/if}
			</HeadAction>
		{/snippet}
	</vigil.PanelHeader>
	{#if !isPro}
		<p class="text-subhead text-muted-foreground">
			{t('Upgrade to Pro to save recurring expense templates and log them in one tap.')}
		</p>
	{:else if failed}
		<p class="text-subhead text-muted-foreground">{t('Could not load the recurring templates.')}</p>
	{:else if recurring.length === 0}
		<p class="text-subhead text-muted-foreground">
			{t('No recurring templates yet. Add rent, subscriptions, or other repeat expenses.')}
		</p>
	{:else}
		<ul>
			{#each recurring as item (item.id)}
				<li
					class="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border py-3 text-subhead"
				>
					<div class="min-w-0 flex-[1_1_9rem]">
						<p class="font-medium wrap-anywhere">{item.title}</p>
						<p class="text-footnote text-muted-foreground">
							{tLabel(item.pillar)}, {tLabel(item.frequency).toLowerCase()}
						</p>
					</div>
					<div class="ml-auto flex items-center gap-2">
						<p class="shrink-0 font-medium tabular-nums">{item.amount}</p>
						<RowAction aria-label={t('Log %@', item.title)} onclick={() => onlog(item.id)}
							>{t('Log')}</RowAction
						>
						<RowAction aria-label={t('Edit %@', item.title)} onclick={() => onedit(item.id)}
							>{t('Edit')}</RowAction
						>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>
