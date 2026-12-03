// Q chart cards: one AssistantChart panel as an ECharts option, its values as
// text, and its summary. Loaded with ChartCard.svelte only when a reply has a
// chart. Every value comes from the server; nothing here computes one.

// The barrel, as every chart page imports it: importing the modules one by one
// splits the shared charts chunk and costs those pages up to 700 bytes.
import { allocationColors, multiSeriesBar, multiSeriesLine } from '#lib/charts/index.js';
import type { ChartSpec } from '#lib/charts/types.js';
import {
	compactMoney,
	intlLocale,
	money,
	normalise,
	percentPoints,
	type AppLocale
} from '#lib/money.js';
import type { AssistantChartPanel, AssistantChartRow } from './types.js';

const NOT_REPORTED = '—';

/** The id prefix of a Q chart. chartKind in theme.ts knows it. */
export const ASSISTANT_CHART_ID = 'q_chart_';

/**
 * The companies compared with the first one, which is drawn in ink: ocean, rust
 * and violet. No gold (DESIGN.md), and every pair of the three passes the
 * dataviz checks, not only neighbours, because lines in one chart cross.
 */
export const comparisonColors: readonly string[] = [
	allocationColors[3],
	allocationColors[2],
	allocationColors[4]
];

type Values = AssistantChartPanel['series'][number]['values'];

/**
 * Prints a panel's values: its axis, tooltip, headline, legend and summary all
 * use this. Without a currency a value is a plain number, never dollars.
 */
export function panelFormatter(
	panel: Pick<AssistantChartPanel, 'format' | 'currency'>,
	locale: AppLocale
): (value: unknown) => string {
	const print = valuePrinter(panel, locale);
	return (value) =>
		typeof value === 'number' && Number.isFinite(value) ? print(value) : NOT_REPORTED;
}

function valuePrinter(
	{ format, currency }: Pick<AssistantChartPanel, 'format' | 'currency'>,
	locale: AppLocale
): (value: number) => string {
	const plain = (options: Intl.NumberFormatOptions) => {
		const number = new Intl.NumberFormat(intlLocale(locale), options);
		return (value: number) => normalise(number.format(value));
	};
	switch (format) {
		case 'percent':
			return (value) => percentPoints(value * 100, locale);
		case 'ratio': {
			const ratio = plain({ maximumFractionDigits: 2 });
			return (value) => ratio(value) + 'x';
		}
		case 'perShare':
			if (currency) return (value) => money(value, currency, locale);
			return plain({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
		case 'currency':
			if (currency) return (value) => compactMoney(value, currency, locale);
			break;
		case 'shares':
			break;
	}
	// A share count, or an amount whose currency the server did not send.
	return plain({ notation: 'compact', maximumFractionDigits: 2 });
}

/**
 * Each company's colour, the same in every panel. The first company is missing
 * from the map: it is drawn in the theme's ink, and the others are compared to it.
 */
export function seriesColors(chart: AssistantChartRow): ReadonlyMap<string, string> {
	const symbols = new Set(chart.panels.flatMap((p) => p.series.map((s) => s.symbol)));
	return new Map(
		[...symbols]
			.slice(1)
			.map((symbol, i) => [symbol, comparisonColors[i % comparisonColors.length]])
	);
}

/**
 * Whether the line needs markers: a point between two gaps has no line to it,
 * and fewer than three points are points, not a trend (DESIGN.md, Charts).
 */
function needsMarkers(values: Values): boolean {
	const reported = (i: number) => values[i] != null;
	const points = values.flatMap((_, i) => (reported(i) ? [i] : []));
	return points.length < 3 || points.some((i) => !reported(i - 1) && !reported(i + 1));
}

/**
 * One panel's chart. Null when it has nothing to draw. `chartID` must start
 * with ASSISTANT_CHART_ID and hold no text the model wrote: the theme reads it.
 */
export function panelOption(
	panel: AssistantChartPanel,
	chartID: string,
	{ locale = 'en', colors }: { locale?: AppLocale; colors?: ReadonlyMap<string, string> } = {}
): ChartSpec | null {
	const bar = panel.kind === 'bar';
	const spec = (bar ? multiSeriesBar : multiSeriesLine)(
		chartID,
		panel.periods,
		panel.series.map((s) => ({ name: s.symbol, values: s.values }))
	);
	if (!spec) return null;

	const print = panelFormatter(panel, locale);
	const base = spec.option as unknown as {
		tooltip: object;
		yAxis: { axisLabel: object }[];
		series: object[];
	};
	const option = {
		...base,
		// The card names the series itself.
		legend: undefined,
		grid: [{ left: 0, top: 8, right: 8, bottom: 0, containLabel: true }],
		tooltip: {
			...base.tooltip,
			// Not `formatter`: ECharts' own tooltip escapes the names and lists every series.
			valueFormatter: print,
			axisPointer: { type: bar ? 'shadow' : 'line', snap: true }
		},
		yAxis: base.yAxis.map((axis) => ({
			...axis,
			// A line shows its movement; a filled mark is read from zero.
			scale: panel.kind === 'line',
			splitNumber: 3,
			axisLabel: { ...axis.axisLabel, formatter: print }
		})),
		series: base.series.map((series, i) => {
			const { symbol, values } = panel.series[i];
			const color = colors?.get(symbol);
			// The tooltip lists every company, so none is dimmed or recoloured on hover.
			// ECharts would lighten the hovered mark, cannot read the theme's oklch
			// ink, and would draw it in no colour.
			const emphasis = { disabled: true };
			// theme.ts draws an ink series in the ink of the active appearance.
			const shared = { ...series, emphasis, ink: !color, itemStyle: { color } };
			if (bar) return { ...shared, barMaxWidth: 24, barGap: '10%' };
			return {
				...shared,
				showSymbol: needsMarkers(values),
				showAllSymbol: true,
				symbol: 'circle',
				symbolSize: 7,
				lineStyle: { width: 2, color },
				...(panel.kind === 'area' ? { areaStyle: { opacity: 0.15 } } : {})
			};
		})
	};
	return { ...spec, option: option as unknown as ChartSpec['option'] };
}

/**
 * The panel in words for a screen reader: each company's first and last
 * reported value. Periods and numbers only, so it needs no translation.
 */
export function panelSummary(panel: AssistantChartPanel, locale: AppLocale): string {
	const print = panelFormatter(panel, locale);
	const companies = panel.series.map(({ symbol, values }) => {
		const points = values.flatMap((value, i) =>
			value == null ? [] : [`${panel.periods[i] ?? ''} ${print(value)}`.trim()]
		);
		const ends = points.length > 1 ? [points[0], points[points.length - 1]] : points;
		return `${symbol}: ${ends.join(', ') || NOT_REPORTED}.`;
	});
	return [`${panel.title}.`, ...companies].join(' ');
}
