import { describe, expect, it } from 'vitest';
import { themedOptionPatch, type ThemeEnv } from '#lib/charts/theme.js';
import type { ChartSpec } from '#lib/charts/types.js';
import { money } from '#lib/money.js';
import { chartTabSpec, priceChartSpec, priceChartTab } from './price-chart.js';

const env: ThemeEnv = {
	dark: false,
	cssVar: (_n, f) => f,
	reducedMotion: false,
	coarsePointer: false
};

const bars = [
	{ date: '2026-11-20T00:00:00Z', close: 10.5 },
	{ date: '2026-11-21T00:00:00Z', close: 10.78 }
];

/** The tooltip HTML the themed chart shows for its last point. */
function tooltip(spec: ChartSpec): string {
	const next = themedOptionPatch(spec.option, spec.id, {
		...env,
		currency: spec.currency,
		locale: spec.locale
	});
	const tip: unknown = next.tooltip;
	const f: unknown = tip && typeof tip === 'object' ? Reflect.get(tip, 'formatter') : undefined;
	expect(typeof f).toBe('function');
	return typeof f === 'function'
		? String(Reflect.apply(f, undefined, [[{ name: 'Nov 21', value: 10.78 }]]))
		: '';
}

describe('Chart tab', () => {
	it('carries the listing currency from the profile', () => {
		const tab = priceChartTab(bars, 'EUR');
		expect(tab.hasData).toBe(true);
		expect(tab.currency).toBe('EUR');
		expect(tab.labels).toEqual(['Nov 20', 'Nov 21']);
	});

	it('draws oldest first when the API sends the newest first', () => {
		const tab = priceChartTab(bars.toReversed(), 'EUR');
		expect(tab.labels).toEqual(['Nov 20', 'Nov 21']);
		expect(tab.values).toEqual([10.5, 10.78]);
	});

	it('shows the series currency in the tooltip, never a dollar for a euro stock', () => {
		const html = tooltip(chartTabSpec(priceChartTab(bars, 'EUR'), 'pt-PT')!);
		expect(html).toBe('Nov 21<br/><strong>10,78 €</strong>');
		expect(tooltip(chartTabSpec(priceChartTab(bars, 'USD'), 'en')!)).toContain('$10.78');
	});

	it('says the currency is unknown rather than guessing one', () => {
		expect(tooltip(chartTabSpec(priceChartTab(bars, ''), 'en')!)).toContain('10.78 —');
	});
});

describe('priceChartSpec', () => {
	const points = [
		{ date: '2026-11-20', close: 118 },
		{ date: '2026-11-23', close: 243 },
		{ date: '2026-12-04', close: 136.6699981689453 }
	];
	const newYear = [{ date: '2025-12-30', close: 120 }, ...points];
	const opts = { currency: 'USD', buyPrice: null, locale: 'en' } as const;

	type Line = {
		type: string;
		data: { value: number }[];
		lineStyle: { color: string; type?: string };
		areaStyle?: unknown;
	};
	type Option = {
		series: Line[];
		xAxis: { data: string[] }[];
		yAxis: { scale: boolean; min: number; max: number }[];
	};
	/** The option as the page draws it, with the text colour marked. */
	const drawn = (spec: ChartSpec) => {
		const built = spec.option as unknown as Option;
		const themed = themedOptionPatch(spec.option, spec.id, {
			...env,
			cssVar: (name, fallback) => (name === '--chart-line' ? 'text colour' : fallback),
			currency: spec.currency,
			locale: spec.locale,
			trend: spec.trend
		});
		return { ...built, series: themed.series as Line[] };
	};

	it('draws the closes in the text colour, on an axis that starts near them', () => {
		const { series, yAxis } = drawn(priceChartSpec(points, opts)!);
		expect(series).toHaveLength(1);
		expect(series[0].lineStyle.color).toBe('text colour');
		// An area on an axis that does not start at 0 would overstate the move.
		expect(series[0].areaStyle).toBeUndefined();
		expect(series[0].data.map((d) => d.value)).toEqual([118, 243, 136.6699981689453]);
		expect(yAxis[0]).toMatchObject({ scale: true, min: 100, max: 250 });
	});

	it('writes the year when the range crosses New Year', () => {
		const labels = (p: typeof points, locale: 'en' | 'pt-PT') =>
			drawn(priceChartSpec(p, { ...opts, locale })!).xAxis[0].data;
		expect(labels(points, 'en')).toEqual(['Nov 20', 'Nov 23', 'Dec 4']);
		expect(labels(newYear, 'en').slice(0, 2)).toEqual(['Dec 30, 2025', 'Nov 20, 2026']);
		expect(labels(points, 'pt-PT')).toEqual(['20 nov', '23 nov', '4 dez']);
		expect(labels(newYear, 'pt-PT')[0]).toBe('30 dez 2025');
	});

	it('prints money in the currency of the series', () => {
		expect(tooltip(priceChartSpec(points, opts)!)).toContain('$10.78');
		expect(
			tooltip(priceChartSpec(points, { ...opts, currency: 'EUR', locale: 'pt-PT' })!)
		).toContain(money(10.78, 'EUR', 'pt-PT'));
		expect(tooltip(priceChartSpec(points, { ...opts, currency: null })!)).toContain(
			money(10.78, null, 'en')
		);
	});

	it('marks the buy price with a second, dashed line', () => {
		const { series, yAxis } = drawn(priceChartSpec(points, { ...opts, buyPrice: 210 })!);
		expect(series).toHaveLength(2);
		// The tooltip reads the first series.
		expect(series[0].data[0].value).toBe(118);
		expect(series[1].data.map((d) => d.value)).toEqual([210, 210, 210]);
		expect(series[1].lineStyle.type).toBe('dashed');
		expect(yAxis[0]).toMatchObject({ min: 100, max: 250 });
	});

	it('leaves out a buy price off the scale, and does not stretch for it', () => {
		const { series, yAxis } = drawn(priceChartSpec(points, { ...opts, buyPrice: 1200 })!);
		expect(series).toHaveLength(1);
		expect(yAxis[0]).toMatchObject({ min: 100, max: 250 });
	});

	it('has a name for assistive tech', () => {
		expect(priceChartSpec(points, opts)?.summary).toBe('Price history');
		expect(priceChartSpec(points, { ...opts, locale: 'pt-PT' })?.summary).toBe(
			'Histórico de preços'
		);
	});

	it('draws nothing without a line', () => {
		expect(priceChartSpec([], opts)).toBeNull();
		expect(priceChartSpec(points.slice(0, 1), opts)).toBeNull();
	});
});
