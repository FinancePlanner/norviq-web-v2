import { describe, expect, test } from 'vitest';
import { allocationColors } from '#lib/charts/palette.js';
import { chartKind } from '#lib/charts/theme.js';
import golden from './__fixtures__/assistant_chart_turn.golden.json';
import {
	ASSISTANT_CHART_ID,
	comparisonColors,
	panelFormatter,
	panelOption,
	panelSummary,
	seriesColors
} from './chart.js';
import type { AssistantChartPanel, AssistantChartRow } from './types.js';

const chart = golden.message.chart as AssistantChartRow;
const [revenue, margin] = chart.panels;
const ID = ASSISTANT_CHART_ID + 'x_0';

interface BuiltSeries {
	name: string;
	type: string;
	data: { value: number | string | null }[];
	showSymbol?: boolean;
	ink?: boolean;
	areaStyle?: { opacity: number };
	lineStyle?: { color?: string };
	itemStyle?: { color?: string };
}
interface BuiltOption {
	legend?: unknown;
	xAxis: { data: string[] }[];
	yAxis: { scale?: boolean; axisLabel: { formatter: (v: unknown) => string } }[];
	tooltip: { valueFormatter: (v: unknown) => string; formatter?: unknown };
	series: BuiltSeries[];
}
const built = (panel: AssistantChartPanel, colors?: ReadonlyMap<string, string>) =>
	panelOption(panel, ID, { colors })!.option as unknown as BuiltOption;

/** A panel of one metric for one symbol. */
const single = (
	over: Partial<AssistantChartPanel>,
	values: (number | null)[]
): AssistantChartPanel => ({
	...margin,
	series: [{ symbol: 'AAPL', label: 'x', values }],
	...over
});

describe('panelOption', () => {
	test('the theme knows the id of a Q chart', () => {
		const { id } = panelOption({ ...revenue, kind: 'line' }, `${ASSISTANT_CHART_ID}7c1f-0`)!;
		expect(chartKind(id, [{ type: 'line' }])).toBe('other');
	});

	test('line panel maps periods to x labels and series names to symbols', () => {
		const option = built({ ...revenue, kind: 'line' });
		expect(option.xAxis[0].data).toEqual(['FY2022', 'FY2023', 'FY2024']);
		expect(option.series.map((s) => [s.name, s.type])).toEqual([
			['AAPL', 'line'],
			['MSFT', 'line']
		]);
		expect(option.series[0].areaStyle).toBeUndefined();
	});

	test('area panel adds areaStyle to every series', () => {
		const option = built({ ...revenue, kind: 'area' });
		expect(option.series.map((s) => s.type)).toEqual(['line', 'line']);
		expect(option.series.map((s) => s.areaStyle?.opacity)).toEqual([0.15, 0.15]);
	});

	test('bar panel uses multiSeriesBar', () => {
		expect(built(revenue).series.map((s) => s.type)).toEqual(['bar', 'bar']);
	});

	test('a filled panel keeps its zero line; a line panel fits its values', () => {
		expect(built(revenue).yAxis[0].scale).toBeFalsy();
		expect(built({ ...revenue, kind: 'area' }).yAxis[0].scale).toBeFalsy();
		expect(built(margin).yAxis[0].scale).toBe(true);
	});

	test('null values stay null (gaps), not 0', () => {
		for (const kind of ['bar', 'line'] as const) {
			const [apple, microsoft] = built({ ...revenue, kind }).series;
			expect(apple.data.map((d) => d.value)).toEqual([394328000000, 383285000000, 391035000000]);
			// '-' is ECharts' empty value, the same as null: nothing is drawn.
			expect(microsoft.data.map((d) => d.value)).toEqual([198270000000, '-', 245122000000]);
		}
	});

	test('a point with no neighbour gets a marker, since no line reaches it', () => {
		const marked = (values: (number | null)[]) => {
			const periods = values.map((_, i) => `FY${i}`);
			return built(single({ kind: 'line', periods }, values)).series[0].showSymbol;
		};
		expect(marked([1, null, 3, 4])).toBe(true);
		expect(marked([1, 2, 3])).toBe(false);
		expect(marked([1, 2, null, 4, 5])).toBe(false);
		// Two points are points, not a trend (DESIGN.md).
		expect(marked([1, 2])).toBe(true);
	});

	test('draws no ECharts legend: the card has its own', () => {
		expect(built(revenue).legend).toBeUndefined();
	});

	test('the axis and the tooltip print as the headline does', () => {
		for (const panel of [revenue, margin]) {
			const option = built(panel);
			const value = panel.series[0].values[0];
			const print = panelFormatter(panel, 'en');
			expect(option.yAxis[0].axisLabel.formatter(value)).toBe(print(value));
			expect(option.tooltip.valueFormatter(value)).toBe(print(value));
			expect(option.tooltip.formatter).toBeUndefined();
		}
	});

	test('a company keeps its colour; the first one is left to the theme ink', () => {
		const colors = seriesColors(chart);
		expect([...colors]).toEqual([['MSFT', comparisonColors[0]]]);
		const bars = built(revenue, colors).series;
		expect(bars.map((s) => s.ink)).toEqual([true, false]);
		expect(bars.map((s) => s.itemStyle?.color)).toEqual([undefined, comparisonColors[0]]);
		const lines = built({ ...revenue, kind: 'line' }, colors).series;
		expect(lines.map((s) => s.lineStyle?.color)).toEqual([undefined, comparisonColors[0]]);
	});

	test('four companies get four different colours', () => {
		const series = ['A', 'B', 'C', 'D'].map((symbol) => ({ symbol, label: '', values: [1] }));
		const colors = seriesColors({ ...chart, panels: [{ ...revenue, series }] });
		expect(colors.has('A')).toBe(false);
		expect(new Set(colors.values()).size).toBe(3);
	});

	test('compares in categorical colours, and never in gold', () => {
		expect(new Set(comparisonColors).size).toBe(3);
		expect(comparisonColors).not.toContain(allocationColors[0]);
		expect(comparisonColors.every((c) => allocationColors.includes(c))).toBe(true);
	});

	test('is null when there is nothing to draw', () => {
		expect(panelOption({ ...revenue, periods: [] }, ID)).toBeNull();
		expect(panelOption({ ...revenue, series: [] }, ID)).toBeNull();
	});
});

describe('panelFormatter', () => {
	test('headline formats with the panel format (currency compact, percent)', () => {
		expect(panelFormatter(revenue, 'en')(391035000000)).toBe('$391.04B');
		expect(panelFormatter(margin, 'en')(margin.headline!.value)).toBe('46.2%');
	});

	test('a negative value carries the real minus sign', () => {
		expect(panelFormatter(margin, 'en')(-0.1234)).toBe('−12.3%');
		expect(panelFormatter(revenue, 'en')(-1500000000)).toBe('−$1.5B');
	});

	test.each([
		['ratio', null, 28.456, '28.46x'],
		['shares', null, 15115823000, '15.12B'],
		['perShare', 'EUR', 6.1, '€6.10'],
		['perShare', null, 6.1, '6.10'],
		// Companies that report in different currencies: a number, never dollars.
		['currency', null, 391035000000, '391.04B'],
		['currency', undefined, 950, '950'],
		['currency', 'EUR', 391035000000, '€391.04B'],
		// A format added later under the same version still prints a plain number.
		['somethingNew', null, 1500, '1.5K']
	] as const)('%s in %s prints %d as %s', (format, currency, value, text) => {
		const panel = { ...revenue, format, currency } as AssistantChartPanel;
		expect(panelFormatter(panel, 'en')(value)).toBe(text);
	});

	test('follows the app locale', () => {
		expect(panelFormatter(margin, 'pt-PT')(0.4621)).toBe('46,2%');
		expect(panelFormatter({ ...revenue, currency: 'EUR' }, 'pt-PT')(391035000000)).toMatch(
			/^391,04.*€$/
		);
		expect(panelFormatter({ ...margin, format: 'ratio' }, 'pt-PT')(28.456)).toBe('28,46x');
	});

	test('a value that was not reported is a dash, never 0', () => {
		for (const missing of [null, undefined, '-', NaN])
			expect(panelFormatter(revenue, 'en')(missing)).toBe('—');
	});
});

describe('panelSummary', () => {
	test('reads the first and last reported value of each company', () => {
		expect(panelSummary(revenue, 'en')).toBe(
			'Revenue. AAPL: FY2022 $394.33B, FY2024 $391.04B. MSFT: FY2022 $198.27B, FY2024 $245.12B.'
		);
	});

	test('skips gaps at the ends, and says one value once', () => {
		expect(panelSummary(single({ title: 'Margin' }, [null, 0.44, null]), 'en')).toBe(
			'Margin. AAPL: FY2023 44.0%.'
		);
		expect(panelSummary(single({ title: 'Margin' }, [null, null, null]), 'en')).toBe(
			'Margin. AAPL: —.'
		);
	});
});
