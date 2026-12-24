<script lang="ts">
	// The chart under a Q reply: one panel per metric, with the numbers as the
	// server sent them. Message.svelte loads it only for a reply that has a chart.
	// All text from the payload renders as plain text.
	import EChart from '#lib/charts/EChart.svelte';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		ASSISTANT_CHART_ID,
		panelFormatter,
		panelOption,
		panelSummary,
		seriesColors
	} from '../chart.js';
	import type { AssistantChartRow } from '../types.js';

	let { chart }: { chart: AssistantChartRow } = $props();

	const colors = $derived(seriesColors(chart));
	const panels = $derived(
		chart.panels.map((panel, i) => ({
			panel,
			print: panelFormatter(panel, locale()),
			summary: panelSummary(panel, locale()),
			spec: panelOption(panel, `${ASSISTANT_CHART_ID}${chart.id}_${i}`, {
				locale: locale(),
				colors
			})
		}))
	);
</script>

<div class="q-chart" data-q-chart>
	<h3 class="q-chart-title">{chart.title}</h3>
	<p class="q-chart-note">
		{[chart.subtitle, chart.periodLabel].filter(Boolean).join(' · ')}
	</p>
	<div class="q-chart-panels">
		{#each panels as { panel, print, summary, spec }, i (i)}
			<section class="q-chart-panel">
				<h4 class="q-chart-panel-title">{panel.title}</h4>
				{#if panel.headline}
					<p class="q-chart-head">
						<strong>{print(panel.headline.value)}</strong>
						<span class="q-chart-note">{tLabel(panel.headline.caption)}</span>
					</p>
				{:else}
					<ul class={['q-chart-head', panel.series.length > 2 && 'q-chart-pairs']}>
						{#each panel.series as series, s (s)}
							<li>
								<span
									class="q-chart-key"
									style:background={colors.get(series.symbol) ?? 'var(--chart-line)'}
								></span>
								<span>{series.symbol}</span>
								<span class="q-chart-latest">{print(series.latest)}</span>
							</li>
						{/each}
					</ul>
				{/if}
				{#if spec}
					<!-- themed: Quick Q sits outside .app-page-content, where theming is the default. -->
					<EChart {...spec} height="10.5rem" {summary} themed />
				{/if}
			</section>
		{/each}
	</div>
	<footer class="q-chart-note">
		<p>{t('Source: %@ · Norviq', chart.source)}</p>
		{#if chart.footnote}<p>{tLabel(chart.footnote)}</p>{/if}
	</footer>
</div>

<style>
	/* The card reads its own width: it sits in a chat bubble, not in a page. */
	.q-chart {
		container: q-chart / inline-size;
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border);
		font-variant-numeric: tabular-nums;
	}
	.q-chart-title {
		font-size: 1.0625rem;
		font-weight: 600;
		line-height: 1.3;
	}
	.q-chart-note {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		line-height: 1rem;
	}
	.q-chart-panels {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.25rem 1.5rem;
		margin-block: 1rem 0.75rem;
	}
	/* Charts in one row line up even when a title wraps. */
	.q-chart-panel {
		display: flex;
		min-width: 0;
		flex-direction: column;
	}
	.q-chart-panel > :global(:last-child) {
		margin-top: auto;
	}
	.q-chart-panel-title {
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.125rem;
	}
	/* Two lines in every panel: a headline with its caption, or a legend. */
	.q-chart-head {
		min-height: 2.5rem;
		margin-block: 0.25rem 0.5rem;
		font-size: 0.8125rem;
		line-height: 1.25rem;
	}
	.q-chart-head strong {
		display: block;
		font-size: 1.25rem;
		font-weight: 600;
		line-height: 1.5rem;
	}
	.q-chart-head li {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		white-space: nowrap;
	}
	/* Three or four companies: two to a line while a symbol and its value fit. */
	.q-chart-pairs {
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
		column-gap: 1rem;
	}
	.q-chart-pairs li {
		min-width: max-content;
		flex: 1 1 8rem;
	}
	.q-chart-key {
		width: 0.625rem;
		height: 0.625rem;
		flex: none;
		border-radius: 2px;
	}
	.q-chart-latest {
		margin-left: auto;
		font-weight: 600;
	}
	@container q-chart (min-width: 30rem) {
		.q-chart-panels {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		/* A panel alone in the last row takes the row. */
		.q-chart-panel:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}
	@container q-chart (min-width: 900px) {
		.q-chart-panels:has(> :nth-child(3)) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.q-chart-panel:last-child:nth-child(3n) {
			grid-column: auto;
		}
	}
</style>
