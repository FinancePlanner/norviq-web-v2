<script lang="ts">
	import { axisTicks } from './change.js';
	// The top of Holdings, on the page surface: the portfolio figure and its
	// change over the chart, one strip of figures, then the ways further in.
	// DS 2.0 P1: the figure is in the data's currency, the change carries the
	// range it was measured over, and stale, short or mixed-currency history
	// says so instead of drawing a trend.
	import { page } from '$app/state';
	import type { EChartsOption } from 'echarts';
	import { Icon, MetaLine } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { AppLocale } from '#lib/money.js';
	import { PERF_RANGES, type FigureVM } from './hero-vm.js';
	import type { HoldingsViewModel } from './types.js';

	let { vm, showCadence }: { vm: HoldingsViewModel; showCadence: boolean } = $props();

	const hero = $derived(vm.hero);
	// Everything the chart draws, as text: a poll that changes none of it leaves
	// the chart alone, and with it an open tooltip.
	const drawn = $derived(
		JSON.stringify([vm.chartLabels, vm.chartValues, hero?.currency, locale(), hero?.chartSummary])
	);
	const chart = $derived.by(() => {
		const [labels, values, currency, lang, summary] = JSON.parse(drawn) as [
			string[],
			number[],
			string | null | undefined,
			AppLocale,
			string | null | undefined
		];
		if (labels.length === 0) return null;
		const spec = wealthLine('portfolio-chart', labels, values, {
			currency,
			locale: lang,
			trend: 'neutral',
			summary
		});
		if (!spec) return null;
		// The axis starts near the values, not at zero, so the line has no fill
		// under it: an area on a cut axis would overstate the move. A few solid
		// grid lines and dates. Every point has a marker for the pointer; only the last
		// one shows without it.
		const option = spec.option as {
			series: Record<string, unknown>[];
			xAxis: Record<string, unknown>[];
			yAxis: Record<string, unknown>[];
		};
		const last = values.length - 1;
		const dated = new Set([0, 1, 2, 3, 4].map((i) => Math.round((i * last) / 4)));
		return {
			...spec,
			option: {
				...option,
				// The poll redraws it; nothing should move.
				animation: false,
				series: option.series.map((s) => ({
					...s,
					data: values.map((value, i) => ({
						value,
						symbolSize: 8,
						itemStyle: { opacity: i === last ? 1 : 0 }
					})),
					emphasis: { itemStyle: { opacity: 1 }, lineStyle: {} },
					smooth: false,
					areaStyle: undefined,
					symbol: 'circle',
					showSymbol: true,
					showAllSymbol: true
				})),
				xAxis: option.xAxis.map((a) => ({
					...a,
					boundaryGap: false,
					axisLabel: {
						...(a.axisLabel as object),
						interval: (i: number) => dated.has(i),
						alignMinLabel: 'left',
						alignMaxLabel: 'right',
						hideOverlap: true
					}
				})),
				yAxis: option.yAxis.map((a) => ({
					...a,
					scale: true,
					position: 'right',
					...axisTicks(values),
					splitLine: { show: true, lineStyle: { type: 'solid' } }
				}))
			} as EChartsOption
		};
	});

	// The change over the range. With a holding unpriced there is none (it would
	// read as a loss), so today's, which leaves the holding out, stands in.
	const change = $derived.by(() => {
		if (hero?.delta) return hero.delta;
		if (!hero?.unpricedNote || hero.asOfCaption || !vm.today) return null;
		const { amount, percent, direction } = vm.today;
		return {
			text: percent ? `${amount} (${percent})` : amount,
			basis: t('today'),
			direction
		};
	});

	const tone = (direction: FigureVM['direction'] | undefined) =>
		direction === 'up'
			? 'text-[var(--color-gain)]'
			: direction === 'down'
				? 'text-[var(--color-loss)]'
				: '';

	const sentiment = $derived(vm.sentiment);
	const showSentiment = $derived(sentiment.show && sentiment.badge.hasReading);
</script>

{#snippet figure(label: string, value: FigureVM | null)}
	<div class="holdings-stat">
		<dt>{label}</dt>
		<dd class={tone(value?.direction)}>
			{#if value}
				{value.amount}
				{#if value.percent}<span class="text-footnote font-medium">{value.percent}</span>{/if}
			{:else}
				<vigil.MoneyText value={null} currency={null} />
			{/if}
		</dd>
	</div>
{/snippet}

<div class="flex flex-col gap-4">
	<section class="holdings-overview">
		<div class="holdings-value">
			<h2 class="text-subhead text-muted-foreground">{tLabel(vm.heroLabel)}</h2>
			<p class="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.02em] tabular-nums">
				{vm.totalValue}
			</p>
			{#if change}
				<p class="mt-1 text-subhead">
					<span class={['tabular-nums', tone(change.direction)]}>
						{#if change.direction !== 'flat'}
							<span aria-hidden="true">{change.direction === 'up' ? '▲' : '▼'}</span>
						{/if}
						{change.text}
					</span>
					<span class="text-muted-foreground">{change.basis}</span>
				</p>
			{/if}
			{#if hero?.mixedCaption}
				<p class="mt-1 text-footnote text-muted-foreground">{tLabel(hero.mixedCaption)}</p>
			{/if}
			{#if hero?.asOfCaption}
				<p class="mt-1 text-footnote text-muted-foreground">{tLabel(hero.asOfCaption)}</p>
			{/if}
			{#if hero?.unpricedNote}
				<p class="mt-1 text-footnote text-muted-foreground">{hero.unpricedNote}</p>
			{/if}
		</div>
		{#if chart}
			<div class="holdings-chart">
				<EChart {...chart} />
			</div>
		{:else if hero?.historyNote}
			<p class="holdings-chart text-subhead text-muted-foreground">{tLabel(hero.historyNote)}</p>
		{/if}
		{#if hero}
			<div class="holdings-range">
				<vigil.RangeControl
					ranges={PERF_RANGES}
					active={hero.range}
					url={page.url}
					label={t('Chart range')}
				/>
			</div>
		{/if}
	</section>

	<div>
		<dl class="holdings-strip">
			<div class="holdings-stat">
				<dt>{t('Holdings')}</dt>
				<dd>{vm.holdingsValue}</dd>
			</div>
			<div class="holdings-stat">
				<dt>{t('Cash')}</dt>
				<dd>{vm.cashBalance}</dd>
			</div>
			<div class="holdings-stat">
				<dt>{t('Cost basis')}</dt>
				<dd>{vm.costBasis}</dd>
			</div>
			{@render figure(t('Unrealized gain'), vm.unrealized)}
			{@render figure(t('Today'), vm.today)}
		</dl>
		{#if showCadence || showSentiment}
			<div class="grid gap-4 border-b border-border py-5 sm:auto-cols-fr sm:grid-flow-col sm:gap-8">
				{#if showCadence}
					<a href="/cadence" class="flex items-center justify-between gap-3">
						<span class="min-w-0 text-subhead">
							<span class="block font-semibold">Cadence</span>
							<span class="block text-muted-foreground"
								>{t('See which holdings are cheap or expensive against their own history')}</span
							>
						</span>
						<Icon name="chevron-right" class="size-4 shrink-0 text-muted-foreground" />
					</a>
				{/if}
				{#if showSentiment}
					<a href="/markets/sentiment" class="flex items-center justify-between gap-3">
						<span class="min-w-0 text-subhead">
							<span class="block font-semibold"
								>{t(
									'Retail sentiment: %@, %@',
									tLabel(sentiment.badge.label),
									sentiment.badge.scoreLabel ?? ''
								)}</span
							>
							<MetaLine
								class="text-muted-foreground"
								items={[sentiment.mostBullish, sentiment.mostBearish]}
							/>
							<!-- Coverage goes with the score whenever the score leaves some out. -->
							{#if sentiment.coverageThin || !sentiment.coverageFull}
								<span
									class={[
										'block text-footnote',
										sentiment.coverageThin ? 'text-[var(--color-warning)]' : 'text-muted-foreground'
									]}
								>
									{sentiment.coverageThin
										? t(
												'Based on %@ — too thin to speak for the whole portfolio.',
												tLabel(sentiment.coverageLabel)
											)
										: t('Based on %@.', tLabel(sentiment.coverageLabel))}
								</span>
							{/if}
						</span>
						<Icon name="chevron-right" class="size-4 shrink-0 text-muted-foreground" />
					</a>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.holdings-overview {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.holdings-range :global(nav) {
		display: flex;
	}
	.holdings-range :global(a) {
		flex: 1;
		justify-content: center;
		text-align: center;
	}
	.holdings-strip {
		border-bottom: 1px solid var(--border);
	}
	.holdings-stat {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) 0;
		font-size: var(--text-subhead);
	}
	.holdings-stat + .holdings-stat {
		border-top: 1px solid var(--border);
	}
	.holdings-stat dt {
		color: var(--muted-foreground);
	}
	.holdings-stat dd {
		margin: 0;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	@media (min-width: 640px) {
		.holdings-overview {
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: end;
		}
		.holdings-chart {
			grid-column: 1 / -1;
			grid-row: 2;
		}
		.holdings-range {
			grid-column: 2;
			grid-row: 1;
		}
		.holdings-strip {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
			gap: var(--space-4) var(--space-8);
			padding: 1.25rem 0;
			border-top: 1px solid var(--border);
		}
		.holdings-stat {
			flex-direction: column;
			gap: var(--space-1);
			padding: 0;
		}
		.holdings-stat + .holdings-stat {
			border-top: 0;
		}
		.holdings-stat dd {
			text-align: left;
		}
	}
</style>
