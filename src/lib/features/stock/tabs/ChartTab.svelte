<script lang="ts">
	// stock.ChartTab — also rendered inside the overview. Go only loaded price
	// history for the chart tab, so the overview always shows the empty state.
	import { EmptyState, SectionCard } from '#lib/components/norviq/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { ChartTabVM } from '../detail.js';
	import { priceChartSpec } from '../price-chart.js';

	let { chart }: { chart: ChartTabVM } = $props();
	// Tooltip and axis in the currency of the price (DS 2.0 money contract).
	const spec = $derived(priceChartSpec(chart, locale()));
</script>

<div class="mt-6">
	<SectionCard title={t('Price history')}>
		{#if chart.hasData}
			<div class="stock-chart-wrap overview-chart-wrap mt-2">
				{#if spec}<EChart {...spec} />{/if}
			</div>
		{:else if chart.error !== ''}
			<p class="mt-2 text-sm text-[var(--color-danger)]">{tLabel(chart.error)}</p>
		{:else}
			<EmptyState
				title={t('No price history')}
				description={t('Market history will appear once data is available for this symbol.')}
			/>
		{/if}
	</SectionCard>
</div>
