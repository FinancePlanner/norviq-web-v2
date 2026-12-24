<script lang="ts">
	// What the portfolio is made of: one bar, then one table per tab.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		EmptyState,
		Icon,
		NativeButton,
		SegmentedControl
	} from '#lib/components/norviq/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import PortfolioListPanel from '#lib/features/portfolio/analytics/PortfolioListPanel.svelte';
	import WeightTable from '#lib/features/portfolio/analytics/WeightTable.svelte';
	import {
		emptyListForm,
		type ListFormVM,
		type PortfolioListRowVM
	} from '#lib/features/portfolio/analytics/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);

	const PATH = '/portfolio/allocation';
	const view = $derived(page.url.searchParams.get('view') ?? '');
	const tabs = [
		{ label: 'Positions', path: PATH },
		{ label: 'Sectors', path: PATH + '?view=sectors' },
		{ label: 'Portfolios', path: PATH + '?view=lists' }
	];
	const activeTab = $derived(
		tabs.find((tab) => view !== '' && tab.path.endsWith('=' + view))?.path ?? PATH
	);

	// GET /portfolio/allocation/list[/{id}] filled #list-action-panel; the
	// panel is keyed so each open starts from fresh values.
	let listForm = $state<ListFormVM>(emptyListForm());
	let listFormKey = $state(0);
	function openListForm(list?: PortfolioListRowVM) {
		listForm = list
			? {
					listID: list.id,
					name: list.name,
					isEdit: true,
					isDefault: list.isDefault,
					canDelete: list.canDelete,
					error: ''
				}
			: emptyListForm();
		listFormKey++;
		dialog.openDialog('list-action-dialog');
	}
</script>

<svelte:head>
	<title>{t('Allocation')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

{#snippet headerActions()}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger class="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-sm">
			{t('More')}
			<Icon name="chevron-down" class="h-4 w-4" />
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" class="w-56">
			<DropdownMenu.Item onSelect={() => goto('/portfolio/targets')}
				>{t('Targets')}</DropdownMenu.Item
			>
			<DropdownMenu.Item onSelect={() => goto('/portfolio/rebalancing')}
				>{t('Rebalancing')}</DropdownMenu.Item
			>
			<DropdownMenu.Item onSelect={() => goto('/reports/portfolio')}
				>{t('Portfolio report')}</DropdownMenu.Item
			>
			<DropdownMenu.Item onSelect={() => goto('/onboarding/import/csv')}
				>{t('Import CSV')}</DropdownMenu.Item
			>
			<DropdownMenu.Item onSelect={() => goto('/settings/export')}>{t('Export')}</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<a
		href="/portfolio?add=position"
		class="btn-primary inline-flex w-auto items-center px-5 py-2 text-sm">{t('Add position')}</a
	>
{/snippet}

{#snippet listsBody()}
	{#if vm.portfolioLists.length > 0}
		<div>
			<ul class="border-t border-[var(--hairline)]">
				{#each vm.portfolioLists as list (list.id)}
					<li class="flex items-center gap-4 border-b border-[var(--hairline)] py-3">
						<a href={list.holdingsURL} class="group min-w-0 flex-1">
							<span class="font-semibold group-hover:underline">{list.name}</span>
							<span class="text-label block text-muted-foreground"
								>{tLabel(list.positionCount)}</span
							>
						</a>
						<span class="font-semibold tabular-nums">{list.totalValue}</span>
						<NativeButton
							class="btn-secondary shrink-0 px-3 py-1 text-sm"
							data-tui-dialog-trigger=""
							data-tui-dialog-target="list-action-dialog"
							aria-label={t('Edit %@', list.name)}
							onclick={() => openListForm(list)}>{t('Edit')}</NativeButton
						>
					</li>
				{/each}
			</ul>
			<NativeButton
				class="btn-secondary mt-4 px-4 py-2 text-sm"
				data-tui-dialog-trigger=""
				data-tui-dialog-target="list-action-dialog"
				onclick={() => openListForm()}>{t('New list')}</NativeButton
			>
		</div>
	{:else}
		<div>
			<p class="font-semibold">{t('No portfolio lists')}</p>
			<p class="mt-1 text-subhead text-muted-foreground">
				{t('Create lists to organize positions separately from your default portfolio.')}
			</p>
			<NativeButton
				class="btn-secondary mt-4 px-4 py-2 text-sm"
				data-tui-dialog-trigger=""
				data-tui-dialog-target="list-action-dialog"
				onclick={() => openListForm()}>{t('New list')}</NativeButton
			>
		</div>
	{/if}
{/snippet}

<div class="app-page-content vigil-deck-page flex flex-col gap-6">
	<vigil.ModernPageHeader title={t('Allocation')} actions={headerActions} />
	{#if vm.loadError}
		<p class="text-sm text-danger" role="alert">{t('Some allocation data could not be loaded.')}</p>
	{/if}
	{#if vm.totalValue !== ''}
		<div>
			<p class="text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums">
				{vm.totalValue}
			</p>
			<p class="mt-2 text-subhead text-muted-foreground">
				{vm.positionCount === 1 ? t('1 position') : t('%@ positions', vm.positionCount)}
				{#if vm.gain}
					<span class="ms-3"
						><vigil.DeltaText
							fraction={vm.gain.fraction}
							amount={{ value: vm.gain.amount, currency: vm.currency }}
							basis={t('on cost')}
						/></span
					>
				{/if}
			</p>
		</div>
	{/if}
	{#if vm.positions.length > 0}
		<div>
			<div class="allocation-strip" aria-hidden="true">
				{#each vm.positions as row, i (i)}
					<div
						class={row.over ? 'is-over' : ''}
						style:flex-grow={row.weight}
						style:--step={Math.min(i, 8)}
					></div>
				{/each}
			</div>
			{#if vm.topThree !== ''}
				<p class="mt-3 text-subhead">
					{t('The three largest positions make up %@ of the portfolio.', vm.topThree)}
				</p>
			{/if}
		</div>
	{/if}
	<SegmentedControl items={tabs} activePath={activeTab} />
	{#if activeTab === PATH}
		{#if vm.positions.length > 0}
			<WeightTable rows={vm.positions} nameLabel={t('Position')} overLabel={t('Over %@', '25%')} />
		{:else if !vm.loadError}
			<EmptyState
				title={t('No positions yet')}
				description={t('Add positions to your portfolio to see how your wealth is distributed.')}
				actionLabel={t('Add position')}
				actionHref="/portfolio?add=position"
			/>
		{/if}
	{:else if view === 'sectors'}
		{#if vm.sectors.length > 0}
			<div>
				<p class="mb-3 text-subhead text-muted-foreground">
					{t('Norviq reads sectors from your research notes. The rest show as Unknown.')}
				</p>
				<WeightTable rows={vm.sectors} nameLabel={t('Sector')} overLabel={t('Over %@', '35%')} />
			</div>
		{:else if !data.isPro}
			<EmptyState
				title={t('See your split by sector with Pro')}
				description={t('Find out how much of your portfolio moves with one part of the market.')}
				actionLabel={t('View Pro plans')}
				actionHref="/settings/subscription"
			/>
		{:else if !vm.loadError}
			<EmptyState
				title={t('No sector data yet')}
				description={t('Sectors appear once Norviq knows the sector of your holdings.')}
				actionLabel={t('View holdings')}
				actionHref="/portfolio"
			/>
		{/if}
	{:else}
		{@render listsBody()}
	{/if}
	<dialog.Dialog id="list-action-dialog">
		<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
			{#key listFormKey}
				<PortfolioListPanel vm={listForm} />
			{/key}
		</dialog.Content>
	</dialog.Dialog>
</div>

<style>
	.allocation-strip {
		display: flex;
		gap: 2px;
		height: 1.75rem;
		border-radius: var(--radius-sm);
		overflow: hidden;
	}
	.allocation-strip > div {
		flex-basis: 0;
		background: color-mix(
			in oklab,
			var(--muted-foreground) calc(100% - var(--step) * 9%),
			var(--background)
		);
	}
	.allocation-strip > .is-over {
		background: var(--color-warning);
	}
</style>
