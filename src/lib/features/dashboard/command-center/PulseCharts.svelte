<script lang="ts">
	// dashboard.PulseCharts: Go embedded server-built chart HTML; here the specs
	// are built in the browser from the load's plain data (#lib/charts).
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import {
		activityHeatmap,
		spendingLine,
		spendPillarBar,
		type ChartSpec
	} from '#lib/charts/index.js';
	import { locale, tLabel, t } from '#lib/i18n/context.svelte.js';
	import type { CommandCenterViewModel } from './types.js';

	let { vm }: { vm: CommandCenterViewModel } = $props();

	const spending = $derived(
		vm.overview.spendingChart
			? spendingLine(
					'spending-chart',
					vm.overview.spendingChart.labels,
					vm.overview.spendingChart.values,
					{ currency: vm.overview.spendCurrency, locale: locale() }
				)
			: null
	);
	const pillars = $derived(
		vm.pillarSlices ? spendPillarBar('cc-pillar-chart', vm.pillarSlices) : null
	);
	const heatmap = $derived(
		vm.heatmap
			? activityHeatmap('cc-heatmap-chart', vm.heatmap.from, vm.heatmap.to, vm.heatmap.counts)
			: null
	);
</script>

{#snippet tile(title: string, spec: ChartSpec | null, emptyNote: string)}
	<vigil.Panel class="cc-pulse-tile">
		<div class="cc-panel-head">
			<div class="cc-panel-head-copy">
				<h3 class="cc-pulse-title">{tLabel(title)}</h3>
			</div>
		</div>
		{#if spec}
			<EChart {...spec} />
		{:else}
			<p class="cc-panel-note">{tLabel(emptyNote)}</p>
		{/if}
	</vigil.Panel>
{/snippet}

<div class="cc-pulse-grid">
	{@render tile(
		t('Monthly spend'),
		spending,
		vm.overview.spendingChartNote ?? t('Spending trend needs a few months of expenses.')
	)}
	{@render tile(
		t('Spend by pillar (%@)', tLabel(vm.rangeLabel)),
		pillars,
		t('No expenses recorded in this window.')
	)}
	{#if heatmap}
		{@render tile(t('Events per day (%@)', tLabel(vm.rangeLabel)), heatmap, '')}
	{/if}
</div>
