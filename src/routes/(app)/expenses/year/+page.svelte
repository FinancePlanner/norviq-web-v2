<script lang="ts">
	// expenses.YearPage (internal/pages/expenses/year.templ).
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { ChartPlaceholder } from '#lib/components/norviq/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { spendingLine } from '#lib/charts/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { formatFloat } from '#lib/format.js';

	let { data } = $props();
	// The tooltip prints the same currency as the totals beside it.
	const chart = $derived(
		spendingLine('expenses-year-chart', data.labels, data.values, {
			currency: data.currency,
			locale: locale()
		})
	);
</script>

<svelte:head>
	<title>{t('Spending log')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<vigil.CanvasPage
	pageClass="expenses-year-page expenses-modern-page"
	title={t('Spending log')}
	subtitle={String(data.year)}
>
	<div class="figure-strip">
		<vigil.MetricStrip>
			<vigil.Metric label={t('Total spent')} value={data.totalSpent} />
			<vigil.Metric label={t('Total planned')} value={data.totalPlanned} />
			<vigil.Metric label={t('Spending vs last year')} value={data.yoySpent} />
			<vigil.Metric label={t('Plan vs last year')} value={data.yoyPlanned} />
		</vigil.MetricStrip>
	</div>
	{#if chart}
		<section>
			<vigil.PanelHeader title={t('Monthly spending')} />
			<div class="overview-chart-wrap"><EChart {...chart} /></div>
		</section>
	{:else}
		<ChartPlaceholder label={t('Monthly spending')} />
	{/if}
	<section class="money-section">
		<vigil.PanelHeader title={t('Month heatmap')} />
		<div class="month-heatmap-grid">
			{#each data.months as month (month.monthQuery)}
				<a href={'/expenses?month=' + month.monthQuery} class="month-heatmap-cell">
					<p class="month-heatmap-label">{tLabel(month.label)}</p>
					<p class="month-heatmap-spent tabular-nums">{month.spent}</p>
					<p class="month-heatmap-plan">{t('Plan %@', month.planned)}</p>
					<div class="pillar-bar mt-2">
						<div style={`width:${formatFloat(month.heatPct, 0)}%`}></div>
					</div>
				</a>
			{/each}
		</div>
	</section>
</vigil.CanvasPage>
