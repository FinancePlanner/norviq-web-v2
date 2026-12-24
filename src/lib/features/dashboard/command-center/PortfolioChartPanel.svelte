<script lang="ts">
	// dashboard.PortfolioChartPanel.
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import type { OverviewViewModel } from './types.js';

	let { vm }: { vm: OverviewViewModel } = $props();
	const chart = $derived(
		vm.wealthChart
			? wealthLine('wealth-chart', vm.wealthChart.labels, vm.wealthChart.values, {
					currency: vm.currency,
					locale: locale(),
					trend: 'direction',
					summary: vm.wealthChartSummary
				})
			: null
	);
</script>

{#snippet message(text: string)}
	<div class="overview-chart-empty">
		<p>{text}</p>
	</div>
{/snippet}

<div class="dash-panel overview-chart-card">
	<div class="activity-panel-header">
		<div>
			<p class="dash-panel-label">{t('Portfolio performance')}</p>
		</div>
		<a href="/portfolio" class="dash-panel-link">{t('Open holdings')}</a>
	</div>
	<div class="overview-wealth-chart">
		{#if vm.loadErrors.dashboard && vm.loadErrors.reports}
			{@render message(t('Portfolio value is unavailable right now.'))}
		{:else if vm.loadErrors.performance}
			{@render message(t('Portfolio chart is unavailable right now.'))}
		{:else if vm.wealthChartNote}
			{@render message(vm.wealthChartNote)}
		{:else if !chart}
			{@render message(t('Add holdings to build your portfolio chart.'))}
		{:else}
			<EChart {...chart} />
		{/if}
	</div>
</div>
