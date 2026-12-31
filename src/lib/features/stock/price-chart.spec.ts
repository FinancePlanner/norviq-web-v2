import { describe, expect, it } from 'vitest';
import { themedOptionPatch, type ThemeEnv } from '#lib/charts/theme.js';
import type { ChartSpec } from '#lib/charts/types.js';
import { money } from '#lib/money.js';
import { RING, chartTabSpec, priceChartSpec, priceChartTab } from './price-chart.js';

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
	const opts = { currency: 'USD', bought: null, locale: 'en' } as const;

	type Line = {
		type: string;
		data: {
			value: number | null;
			symbol?: string;
			label?: { formatter: string };
		}[];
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

	it('names every grid line exactly', () => {
		const labels = (closes: number[], locale: 'en' | 'pt-PT' = 'en') => {
			const line = closes.map((close, i) => ({ date: `2026-12-0${i + 1}`, close }));
			const spec = priceChartSpec(line, { ...opts, locale })!;
			const { yAxis } = themedOptionPatch(spec.option, spec.id, {
				...env,
				currency: spec.currency,
				locale
			}) as unknown as {
				yAxis: {
					min: number;
					max: number;
					interval: number;
					axisLabel: { formatter: (value: number) => string };
				}[];
			};
			const { min, max, interval, axisLabel } = yAxis[0];
			const lines = Math.round((max - min) / interval) + 1;
			return Array.from({ length: lines }, (_, i) => axisLabel.formatter(min + i * interval));
		};
		expect(labels([101, 149])).toEqual(['$100', '$110', '$120', '$130', '$140', '$150']);
		expect(labels([0.4, 0.9])).toEqual(['$0.4', '$0.5', '$0.6', '$0.7', '$0.8', '$0.9']);
		// "$1.01K" would stand for both 1,005 and 1,010.
		expect(labels([1001, 1014])).toEqual(['$1,000', '$1,005', '$1,010', '$1,015']);
		expect(labels([1001, 1014], 'pt-PT')[1]).toMatch(/^1\s?005\sUS\$$/);
		expect(labels([0.0126, 0.0199])).toEqual(['$0.0125', '$0.0150', '$0.0175', '$0.0200']);
		expect(labels([12_100, 19_900])).toEqual(['$12K', '$14K', '$16K', '$18K', '$20K']);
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

	it('names years under a line of several, and days without a year under a shorter one', () => {
		const under = (from: string, days: number, locale: 'en' | 'pt-PT' = 'en') => {
			const line = Array.from({ length: days }, (_, i) => ({
				date: new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10),
				close: 100 + i
			}));
			const { axisLabel } = (
				priceChartSpec(line, { ...opts, locale })!.option as unknown as {
					xAxis: {
						axisLabel: {
							interval: (i: number) => boolean;
							formatter: (v: string, i: number) => string;
						};
					}[];
				}
			).xAxis[0];
			return line.flatMap((_, i) => (axisLabel.interval(i) ? [axisLabel.formatter('', i)] : []));
		};
		// The one day of 2021 would push 2022 aside.
		expect(under('2021-12-31', 1825)).toEqual(['2022', '2023', '2024', '2025', '2026']);
		expect(under('2021-06-01', 1700)).toEqual(['2021', '2022', '2023', '2024', '2025', '2026']);
		expect(under('2025-12-30', 361)).toEqual(['Dec 30', 'Mar 30', 'Jun 28', 'Sep 26', 'Dec 25']);
		expect(under('2025-12-30', 5, 'pt-PT')[0]).toBe('30 dez');
	});

	it('puts the words of the purchase where the line does not run', () => {
		const label = (close: (i: number) => number, day: number, price: number) => {
			const line = Array.from({ length: 101 }, (_, i) => ({
				date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
				close: close(i)
			}));
			const spec = priceChartSpec(line, { ...opts, bought: { price, date: line[day].date } })!;
			const { series } = spec.option as unknown as {
				series: { data: { label?: { align: string; position: string } }[] }[];
			};
			const { align, position } = series[1].data[day].label!;
			return [align, position];
		};
		// Far above the line there is room: over the mark, to the side with more space.
		expect(label((i) => 50 + i / 10, 80, 60)).toEqual(['right', 'top']);
		expect(label((i) => 50 + i / 10, 20, 60)).toEqual(['left', 'top']);
		// A line that climbs through the words on the left and stays above on the right.
		expect(label((i) => (i < 60 ? 80 + i / 2 : 130), 62, 97)).toEqual(['left', 'top']);
	});

	it('ends the line in a dot', () => {
		const [line] = drawn(priceChartSpec(points, opts)!).series;
		expect(line.data.map((d) => d.symbol)).toEqual(['none', 'none', 'circle']);
	});

	const boughtOn = (date: string, over: Partial<Parameters<typeof priceChartSpec>[1]> = {}) =>
		drawn(priceChartSpec(points, { ...opts, ...over, bought: { price: 210, date } })!);

	it('marks a purchase from its day on, with a dashed line that names the price', () => {
		// The 21st had no close, so the mark stands on the next one.
		const { series, yAxis } = boughtOn('2026-11-21');
		expect(series).toHaveLength(2);
		// The tooltip reads the first series.
		expect(series[0].data[0].value).toBe(118);
		expect(series[1].data.map((d) => d.value)).toEqual([null, 210, 210]);
		expect(series[1].data.map((d) => d.symbol)).toEqual(['none', RING, 'none']);
		expect(series[1].data[1].label?.formatter).toBe('Bought at $210.00');
		expect(series[1].lineStyle.type).toBe('dashed');
		expect(yAxis[0]).toMatchObject({ min: 100, max: 250 });
		expect(boughtOn('2026-11-23', { locale: 'pt-PT' }).series[1].data[1].label?.formatter).toBe(
			'Comprado a ' + money(210, 'USD', 'pt-PT')
		);
	});

	it('draws a purchase from before the range as a line without a mark on a day', () => {
		const [, buy] = boughtOn('2024-01-02').series;
		expect(buy.data.map((d) => d.value)).toEqual([210, 210, 210]);
		expect(buy.data.map((d) => d.symbol)).toEqual(['circle', 'none', 'none']);
		expect(buy.data[0]).toMatchObject({ symbolSize: 1, label: { formatter: 'Bought at $210.00' } });
	});

	it('names a purchase after the last close at the edge, without a mark on a day', () => {
		const [, buy] = boughtOn('2026-12-05').series;
		expect(buy.data.map((d) => d.value)).toEqual([null, null, 210]);
		expect(buy.data[2]).toMatchObject({
			symbol: 'circle',
			symbolSize: 1,
			label: { formatter: 'Bought at $210.00' }
		});
	});

	it('leaves out a buy price off the scale, and does not stretch for it', () => {
		const { series, yAxis } = drawn(
			priceChartSpec(points, { ...opts, bought: { price: 1200, date: '2026-11-23' } })!
		);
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
