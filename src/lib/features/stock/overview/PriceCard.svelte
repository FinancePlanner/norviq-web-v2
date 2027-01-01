<script lang="ts">
	// The price line. The ranges are cut from the closes the page already has, so
	// a click on one only changes the address.
	import { page } from '$app/state';
	import EChart from '#lib/charts/EChart.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { parseRange } from '#lib/ranges.js';
	import type { DetailViewModel } from '../detail.js';
	import { changeOf } from '../figures.js';
	import { priceChartSpec } from '../price-chart.js';
	import { coveredRanges, cutSeries, type PriceSeries, type StockRange } from '../price-series.js';
	import Change from './Change.svelte';

	let {
		vm,
		series,
		today
	}: {
		vm: DetailViewModel;
		/** Undefined while the closes are on the way, null when there are none. */
		series: PriceSeries | null | undefined;
		today: string;
	} = $props();

	const covered = $derived(series ? coveredRanges(series, today) : []);
	const longest = $derived(covered.includes('5Y') ? '5Y' : covered.at(-1));
	const range = $derived(
		longest ? parseRange(page.url.searchParams.get('range'), covered, longest) : null
	);
	const points = $derived(series ? (range ? cutSeries(series, range, today) : series.points) : []);

	/** Of the line on screen, so it is not the return over the same time beside it. */
	const change = $derived.by(() => {
		if (!range || points.length < 2) return null;
		const [first, last] = [points[0].close, points[points.length - 1].close];
		return changeOf(null, (last - first) / first, null, locale(), 1);
	});
	const basis = $derived.by(() => {
		const words: Record<StockRange, string> = {
			'1M': t('over 1 month, daily closes'),
			'3M': t('over 3 months, daily closes'),
			YTD: t('this year, daily closes'),
			'1Y': t('over 1 year, daily closes'),
			'5Y': t('over 5 years, daily closes')
		};
		return range ? words[range] : '';
	});

	const spec = $derived.by(() => {
		if (!series) return null;
		const bought = vm.boughtAt?.currency === series.currency ? vm.boughtAt : null;
		return priceChartSpec(points, { currency: series.currency, bought, locale: locale() });
	});
	const summary = $derived.by(() => {
		if (!change) return spec?.summary;
		const size = change.text.replace(/[+−]/g, '');
		if (change.direction === 'flat') return t('Price history: unchanged %@', basis);
		return t(
			'Price history: %@ %@',
			change.direction === 'up' ? t('up %@', size) : t('down %@', size),
			basis
		);
	});
</script>

<vigil.Panel class="stock-card stock-price-card" titleID="stock-price-title">
	<div class="head">
		<h2 class="nq-panel-title" id="stock-price-title">{t('Price')}</h2>
		{#if change}
			<p class="text-footnote" data-testid="range-change"><Change {change} {basis} /></p>
		{/if}
		{#if range}
			<!-- The page stays where it is; only the line changes. -->
			<div class="ranges" data-sveltekit-noscroll data-sveltekit-keepfocus>
				<vigil.RangeControl
					ranges={covered}
					active={range}
					url={page.url}
					label={t('Chart range')}
				/>
			</div>
		{/if}
	</div>
	{#if spec || series === undefined}
		<div class="plot" data-testid="price-plot" aria-busy={series === undefined}>
			{#if spec}<div class="fill"><EChart {...spec} {summary} height="100%" /></div>{/if}
		</div>
	{:else}
		<p class="text-subhead text-muted-foreground">
			{t('No price history for %@ yet.', vm.symbol)}
		</p>
	{/if}
</vigil.Panel>

<style>
	:global(.stock-price-card) {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}
	/* On a phone: title, change, chart, ranges. */
	.head {
		display: contents;
	}
	.head h2 {
		margin-bottom: calc(-1 * var(--space-2));
	}
	.ranges {
		order: 1;
	}
	.ranges :global(.segmented-control) {
		display: flex;
	}
	.plot {
		position: relative;
		min-height: 15rem;
		flex: 1;
	}
	.fill,
	.fill :global(.container) {
		height: 100%;
	}
	.fill {
		position: absolute;
		inset: 0;
	}
	@media (min-width: 640px) {
		.head {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--space-1) var(--space-3);
			min-height: 2.25rem;
		}
		.head h2 {
			margin-bottom: 0;
		}
		.ranges {
			margin-left: auto;
		}
		.plot {
			min-height: 20rem;
		}
	}
</style>
