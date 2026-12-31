// The stock page's price charts. The tooltip and the axis print the currency of
// the closes (DS 2.0 money contract). Pure.

import type { EChartsOption } from 'echarts';
import { colorCyan, wealthLine, type ChartSpec } from '#lib/charts/index.js';
import { goFormat } from '#lib/features/dashboard/shared.js';
import { axisTicks } from '#lib/features/portfolio/holdings/change.js';
import { translate, translateLabel } from '#lib/i18n/index.js';
import type { AppLocale } from '#lib/money.js';
import { newestFirst } from './figures.js';
import { buyMarker, type PriceSeries } from './price-series.js';
import type { ChartTabVM } from './detail.js';

export function priceChartTab(
	bars: { date: string; close: number }[],
	currency: string
): ChartTabVM {
	const days = newestFirst(bars).toReversed();
	return {
		hasData: true,
		error: '',
		labels: days.map((b) => goFormat(new Date(b.date), 'Jan 2')),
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
	const layout = years.size > 1 ? 'Jan 2, 2006' : 'Jan 2';
	return points.map((p) => translateLabel(locale, goFormat(new Date(p.date), layout)));
}

/**
 * Overview's price line, for the closes of one range; null when they are too few
 * for a line. A buy price on the scale is a dashed line, in `opts.currency` like
 * the closes.
 */
export function priceChartSpec(
	points: PriceSeries['points'],
	opts: { currency: string | null; buyPrice: number | null; locale: AppLocale }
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
		series: Record<string, unknown>[];
		xAxis: Record<string, unknown>[];
		yAxis: Record<string, unknown>[];
	};
	const last = closes.length - 1;
	const dated = new Set([0, 1, 2, 3, 4].map((i) => Math.round((i * last) / 4)));
	const bought = buyMarker(points, opts.buyPrice);
	return {
		...spec,
		option: {
			...option,
			legend: { show: false },
			series: [
				// The axis starts near the closes, not at zero, so there is no fill
				// under the line: an area on a cut axis would overstate the move.
				...option.series.map((s) => ({
					...s,
					smooth: false,
					areaStyle: undefined,
					emphasis: { lineStyle: {} }
				})),
				...(bought === null ? [] : [buyLine(bought, closes.length, locale)])
			],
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
				...axisTicks(closes),
				splitLine: { show: true, lineStyle: { type: 'solid' } }
			}))
		} as EChartsOption
	};
}

/** A second line, because the slim ECharts bundle draws no markLine. */
function buyLine(price: number, length: number, locale: AppLocale) {
	const label = {
		show: true,
		position: 'right',
		offset: [-4, -9],
		color: 'inherit',
		fontSize: 11,
		formatter: translate(locale, 'Buy price')
	};
	return {
		name: 'Buy price',
		type: 'line',
		silent: true,
		// A point has a label only with a symbol, so the first one keeps a dot.
		showSymbol: true,
		data: Array.from({ length }, (_, i) =>
			i === 0 ? { value: price, symbolSize: 1, label } : { value: price, symbol: 'none' }
		),
		emphasis: { disabled: true },
		// The theme swaps this colour for the second line colour of the page.
		lineStyle: { color: colorCyan, type: 'dashed', width: 1 }
	};
}
