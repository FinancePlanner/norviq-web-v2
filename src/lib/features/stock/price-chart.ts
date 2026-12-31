// The stock page's price charts. The tooltip and the axis print the currency of
// the closes (DS 2.0 money contract). Pure.

import type { EChartsOption } from 'echarts';
import { colorCyan, wealthLine, type ChartSpec } from '#lib/charts/index.js';
import { translate, translateLabel, translator } from '#lib/i18n/index.js';
import { intlLocale, money, normalise, type AppLocale } from '#lib/money.js';
import { newestFirst } from './figures.js';
import { buyMarker, priceAxis, type PriceSeries } from './price-series.js';
import type { ChartTabVM } from './detail.js';

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const DAY_AND_YEAR = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

/** "Dec 30" or "Dec 30, 2025"; `translateLabel` makes it "30 dez 2025". */
export function dayText(date: string, withYear = false): string {
	return (withYear ? DAY_AND_YEAR : DAY).format(new Date(date));
}

export function priceChartTab(
	bars: { date: string; close: number }[],
	currency: string
): ChartTabVM {
	const days = newestFirst(bars).toReversed();
	return {
		hasData: true,
		error: '',
		labels: days.map((b) => dayText(b.date)),
		values: days.map((b) => b.close),
		currency: currency.trim() || null
	};
}

/** The Chart tab's chart. */
export function chartTabSpec(chart: ChartTabVM, locale: AppLocale): ChartSpec | null {
	return chart.hasData
		? wealthLine('stock-price-chart', chart.labels, chart.values, {
				currency: chart.currency,
				locale
			})
		: null;
}

/** "Dec 30", or "Dec 30, 2025" for points of more than one year; in Portuguese "30 dez 2025". */
function dayLabels(points: PriceSeries['points'], locale: AppLocale): string[] {
	const years = new Set(points.map((p) => p.date.slice(0, 4)));
	return points.map((p) => translateLabel(locale, dayText(p.date, years.size > 1)));
}

/**
 * What stands under the line, by position: the years when it runs over several,
 * else five days. Without the year, so that both ends fit on a phone; the tooltip
 * has it.
 */
function axisLabels(points: PriceSeries['points'], locale: AppLocale): Map<number, string> {
	const last = points.length - 1;
	const year = (i: number) => points[i].date.slice(0, 4);
	if (Number(year(last)) - Number(year(0)) > 1) {
		const starts = points.flatMap((_, i) => (i === 0 || year(i) !== year(i - 1) ? [i] : []));
		// A few weeks of a first year have no room for its name.
		const shown = starts[1] < last / 12 ? starts.slice(1) : starts;
		return new Map(shown.map((i) => [i, year(i)]));
	}
	return new Map(
		[0, 1, 2, 3, 4]
			.map((n) => Math.round((n * last) / 4))
			.map((i) => [i, translateLabel(locale, dayText(points[i].date))])
	);
}

/**
 * Overview's price line, for the closes of one range; null when they are too few
 * for a line. A purchase whose price is on the scale is a dashed line from its day
 * on, in `opts.currency` like the closes.
 */
export function priceChartSpec(
	points: PriceSeries['points'],
	opts: {
		currency: string | null;
		bought: { price: number; date: string } | null;
		locale: AppLocale;
	}
): ChartSpec | null {
	const { currency, locale } = opts;
	const closes = points.map((p) => p.close);
	const spec =
		points.length > 1
			? wealthLine('stock-price-chart', dayLabels(points, locale), closes, {
					currency,
					locale,
					trend: 'neutral',
					summary: translate(locale, 'Price history')
				})
			: null;
	if (!spec) return null;

	const option = spec.option as {
		grid: Record<string, unknown>[];
		series: Record<string, unknown>[];
		xAxis: Record<string, unknown>[];
		yAxis: Record<string, unknown>[];
	};
	const last = closes.length - 1;
	const axis = priceAxis(closes);
	const under = axisLabels(points, locale);
	const bought = opts.bought && buyMarker(points, opts.bought.price) !== null ? opts.bought : null;
	return {
		...spec,
		option: {
			...option,
			legend: { show: false },
			// Room for half a label over the top grid line, and none to spare.
			grid: option.grid.map((g) => ({ ...g, left: 0, top: 10, right: 0, bottom: 0 })),
			series: [
				// The axis starts near the closes, not at zero, so there is no fill
				// under the line: an area on a cut axis would overstate the move.
				...option.series.map((s) => ({
					...s,
					data: closes.map((value, i) => ({
						value,
						symbol: i === last ? 'circle' : 'none',
						symbolSize: 7
					})),
					showSymbol: true,
					showAllSymbol: true,
					smooth: false,
					areaStyle: undefined,
					emphasis: { lineStyle: {} }
				})),
				...(bought === null ? [] : [buyLine(points, bought, currency, locale)])
			],
			xAxis: option.xAxis.map((a) => ({
				...a,
				boundaryGap: false,
				axisLabel: {
					...(a.axisLabel as object),
					interval: (i: number) => under.has(i),
					formatter: (_: string, i: number) => under.get(i) ?? '',
					alignMinLabel: 'left',
					alignMaxLabel: 'right',
					hideOverlap: true
				}
			})),
			yAxis: option.yAxis.map((a) => ({
				...a,
				scale: true,
				position: 'right',
				...axis,
				axisLabel: { ...(a.axisLabel as object), print: linePrinter(axis, currency, locale) },
				splitLine: { show: true, lineStyle: { type: 'solid' } }
			}))
		} as EChartsOption
	};
}

/**
 * How the grid lines are printed when compact money, with its two decimals, would
 * round one of them: 1,005 as "$1.01K". Undefined when it names them all exactly.
 */
function linePrinter(
	{ min, max, interval }: ReturnType<typeof priceAxis>,
	currency: string | null,
	locale: AppLocale
): ((value: number) => string) | undefined {
	if (interval === undefined || !/^[a-z]{3}$/i.test(currency ?? '')) return undefined;
	const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;
	const lines = Array.from({ length: Math.round((max - min) / interval) + 1 }, (_, i) => {
		const value = min + i * interval;
		return value / 1000 ** Math.max(0, Math.floor(Math.log10(value || 1) / 3));
	});
	if (lines.every((line) => whole(line * 100))) return undefined;
	const digits = [0, 2, 3, 4].find((d) => whole(interval * 10 ** d)) ?? 5;
	const format = new Intl.NumberFormat(intlLocale(locale), {
		style: 'currency',
		currency: currency!,
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
	return (value) => normalise(format.format(value));
}

/** An open circle. ECharts fills its own with white, also on a dark card. */
export const RING =
	'path://M0,5a5,5,0,1,0,10,0a5,5,0,1,0,-10,0ZM1.5,5a3.5,3.5,0,1,1,7,0a3.5,3.5,0,1,1,-7,0Z';

/**
 * Where the words of the purchase stand: beside its first day, over or under its
 * line, on the place the fewest closes run through. The sizes are those of a phone,
 * where a letter takes about 2.3% of the width and the words a tenth of the height.
 */
function labelPlace(closes: number[], start: number, price: number, text: string) {
	const last = closes.length - 1;
	const width = Math.min(last * text.length * 0.023, last / 2);
	const height = (Math.max(price, ...closes) - Math.min(price, ...closes)) * 0.12;
	const sides = start > last / 2 ? (['right', 'left'] as const) : (['left', 'right'] as const);
	const places = sides
		.filter((align) => (align === 'right' ? start : last - start) >= width)
		.flatMap((align) => (['top', 'bottom'] as const).map((position) => ({ align, position })));
	const hits = ({ align, position }: (typeof places)[number]) => {
		const from = align === 'right' ? start - width : start;
		const low = position === 'top' ? price : price - height;
		return closes.filter(
			(close, i) => i >= from && i <= from + width && close >= low && close <= low + height
		).length;
	};
	return places.toSorted((a, b) => hits(a) - hits(b))[0];
}

/**
 * A second line, because the slim ECharts bundle draws no markLine. It starts with
 * an open circle on the first close from the purchase on. A purchase from before the
 * range, or after its last close, has no day here: it stands at that edge without one.
 */
function buyLine(
	points: PriceSeries['points'],
	bought: { price: number; date: string },
	currency: string | null,
	locale: AppLocale
) {
	const last = points.length - 1;
	const after = points.findIndex((p) => p.date >= bought.date);
	const start = after === -1 ? last : after;
	const inRange = after !== -1 && bought.date >= points[0].date;
	const text = translator(locale)('Bought at %@', money(bought.price, currency, locale));
	const label = {
		show: true,
		...labelPlace(
			points.map((p) => p.close),
			start,
			bought.price,
			text
		),
		color: 'inherit',
		fontSize: 12,
		formatter: text
	};
	return {
		name: 'Buy price',
		type: 'line',
		silent: true,
		// A point has a label only with a symbol, so the first one keeps one.
		showSymbol: true,
		showAllSymbol: true,
		data: points.map((_, i) => {
			if (i < start) return { value: null, symbol: 'none' };
			if (i > start) return { value: bought.price, symbol: 'none' };
			return {
				value: bought.price,
				symbol: inRange ? RING : 'circle',
				symbolSize: inRange ? 9 : 1,
				label
			};
		}),
		emphasis: { disabled: true },
		// The theme swaps this colour for the second line colour of the page.
		lineStyle: { color: colorCyan, type: 'dashed', width: 1 }
	};
}
