<script lang="ts">
	// pages/portfolio/sector_gains.templ SectorGainsPage
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { sectorGainsBar } from '#lib/charts/index.js';
	import { EmptyState, ProGateWrap, SectionCard } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	const chart = $derived(
		vm.chart
			? sectorGainsBar('sector-gains-chart', vm.chart.labels.map(tLabel), vm.chart.values)
			: null
	);

	const totalClass = $derived(['text-danger', '', 'text-success'][vm.totalSign + 1]);
	const valueClass = (positive: boolean) =>
		positive ? 'text-success font-medium' : 'text-danger font-medium';
</script>

<svelte:head>
	<title>{t('Sector Gains')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

<ProGateWrap isPro={data.isPro} featureName="Sector gains">
	<div class="app-page-content vigil-deck-page portfolio-sector-gains-page portfolio-modern-page">
		<vigil.ModernPageHeader title={t('Sector Gains')} subtitle={tLabel(vm.subtitle)} />
		<!-- One block: the caption belongs to the total above it. -->
		{#if vm.totalUnrealizedPnl !== '' || vm.totalMarketValue !== ''}
			<div>
				{#if vm.totalUnrealizedPnl !== ''}
					<p
						class={[
							'portfolio-sector-gains-total vigil-mono text-2xl font-semibold tabular-nums',
							totalClass
						]}
					>
						{vm.totalUnrealizedPnl}
					</p>
				{/if}
				{#if vm.totalMarketValue !== ''}
					<p class="mt-1 text-sm text-muted-foreground">
						{t('%@ market value', vm.totalMarketValue)}
					</p>
				{/if}
			</div>
		{/if}
		{#if vm.hasData}
			<!-- Go called vigil.CommandDeck with no children block, so the deck is
			     empty and the two cards below are its siblings. Ported as is. -->
			<vigil.CommandDeck class="is-2col" />
			<SectionCard title={t('Unrealized P/L by sector')}>
				<div class="allocation-chart-wrap">
					{#if chart}<EChart {...chart} />{/if}
				</div>
			</SectionCard>
			<vigil.Panel>
				<vigil.PanelHeader title={t('Sector breakdown')} />
				<vigil.DataTable box={scrollRegion(t('Sector breakdown'))}>
					<thead>
						<tr>
							<th>{t('Sector')}</th>
							<th class="text-right!">P/L</th>
							<th class="text-right!">{t('On cost')}</th>
							<th class="text-right!">{t('Weight')}</th>
						</tr>
					</thead>
					<tbody>
						{#each vm.rows as row (row.sector)}
							<tr>
								<td class="font-medium">{tLabel(row.sector)}</td>
								<td class={['text-right!', valueClass(row.positive)]}>{row.unrealizedPnl}</td>
								<td class={['text-right!', valueClass(row.positive)]}>{row.unrealizedPnlPercent}</td
								>
								<td class="text-right!">{row.weightPercent}</td>
							</tr>
						{/each}
					</tbody>
				</vigil.DataTable>
			</vigil.Panel>
		{:else if vm.loadError}
			<EmptyState
				title={t('Could not load sector gains')}
				description={t('Try again in a moment.')}
				actionLabel={t('Retry')}
				actionHref="/portfolio/sector-gains"
			/>
		{:else}
			<EmptyState
				title={t('No sector gains yet')}
				description={t(
					'Add positions to your portfolio to see unrealized gains grouped by sector.'
				)}
				actionLabel={t('Add position')}
				actionHref="/portfolio"
			/>
		{/if}
	</div>
</ProGateWrap>
