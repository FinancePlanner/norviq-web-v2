<script lang="ts">
	// What the stock costs against its figures, and what it is projected to be worth.
	import { t } from '#lib/i18n/context.svelte.js';
	import ChartPlaceholder from '#lib/components/norviq/ChartPlaceholder.svelte';
	import AnalysisTab from '../analysis/AnalysisTab.svelte';
	import type { DetailViewModel, ForecastTabVM } from '../detail.js';
	import ForecastTab from './ForecastTab.svelte';
	import Later from './Later.svelte';
	import StockPart from './StockPart.svelte';

	let {
		vm,
		forecast
	}: {
		vm: DetailViewModel;
		/** Streamed; null when it was not asked for. */
		forecast: Promise<ForecastTabVM> | ForecastTabVM | null;
	} = $props();
</script>

<!-- The ids are where the addresses of the old tabs lead to (oldStockTab). -->
<StockPart id="analysis" title={t('Analysis')}><AnalysisTab vm={vm.analysis} /></StockPart>
<StockPart id="forecast" title={t('Forecast')} later={forecast !== null}>
	{#if forecast}
		<Later from={forecast} of={vm.symbol}>
			{#snippet children(tab)}<ForecastTab vm={tab} />{/snippet}
		</Later>
	{:else}
		<ChartPlaceholder />
	{/if}
</StockPart>
