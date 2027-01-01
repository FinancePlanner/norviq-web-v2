<script lang="ts">
	// stock.ForecastTab + ForecastScenarioTable
	import { EmptyState, SectionCard } from '#lib/components/norviq/index.js';
	import * as table from '#lib/components/norviq/tui/table/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import type { ForecastTabVM } from '../detail.js';
	import TroubleNote from './TroubleNote.svelte';

	let { vm }: { vm: ForecastTabVM } = $props();
	// Projected share prices. A projection is not a
	// gain or loss, so the line stays ink.
	const spec = $derived(
		vm.chart
			? wealthLine('stock-forecast-chart', vm.chart.labels, vm.chart.values, {
					currency: vm.currency,
					locale: locale(),
					trend: 'neutral'
				})
			: null
	);
</script>

<div class="mt-6 space-y-4">
	{#if vm.hasData}
		{#if spec}
			<SectionCard title={t('Base scenario outlook')}>
				<div class="stock-chart-wrap overview-chart-wrap mt-2">
					<EChart {...spec} />
				</div>
			</SectionCard>
		{/if}
		{#each vm.scenarios as scenario, i (i)}
			<SectionCard title={t('%@ scenario', scenario.kind)}>
				{#if scenario.years.length === 0}
					<p class="text-sm text-muted-foreground">{t('No projected years on file.')}</p>
				{:else}
					<!-- Safari gives the keyboard no way to scroll it unless it can have the focus. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div
						class="stock-forecast-table-wrap mt-4 overflow-x-auto"
						role="region"
						aria-label={t('%@ scenario', scenario.kind)}
						tabindex="0"
					>
						<table.Table class="stock-forecast-table">
							<thead>
								<tr>
									<th>{t('Year')}</th>
									<th>{t('Revenue')}</th>
									<th>{t('Growth')}</th>
									<th>EPS</th>
									<th>{t('Price range')}</th>
								</tr>
							</thead>
							<tbody>
								{#each scenario.years as year, j (j)}
									<tr>
										<td>{year.year}</td>
										<td class="spring-pop" data-motion="spring">{year.revenue}</td>
										<td class="spring-pop" data-motion="spring">{year.revenueGrowth}</td>
										<td class="spring-pop" data-motion="spring">{year.eps}</td>
										<td class="spring-pop" data-motion="spring">{year.priceRange}</td>
									</tr>
								{/each}
							</tbody>
						</table.Table>
					</div>
				{/if}
			</SectionCard>
		{/each}
	{:else if vm.trouble}
		<TroubleNote trouble={vm.trouble} />
	{:else}
		<EmptyState
			title={t('No projections yet')}
			description={t('Scenario projections will appear when insights data is available.')}
		/>
	{/if}
</div>
