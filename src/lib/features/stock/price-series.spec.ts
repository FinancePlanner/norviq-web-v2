import { describe, expect, it } from 'vitest';
import {
	buyMarker,
	coveredRanges,
	cutSeries,
	priceAxis,
	yearRange,
	type PriceSeries
} from './price-series.js';

const DAY = 86_400_000;

/** One close per weekday from `from` to `to`, rising by a tenth a day. */
function weekdays(from: string, to: string): PriceSeries {
	const points: PriceSeries['points'] = [];
	for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) {
		const day = new Date(t);
		if (day.getUTCDay() % 6 === 0) continue;
		points.push({ date: day.toISOString().slice(0, 10), close: 100 + points.length / 10 });
	}
	return { currency: 'USD', points };
}

const prices = (...closes: number[]) =>
	closes.map((close, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, close }));

const fiveYears = weekdays('2021-12-30', '2026-12-29');

describe('coveredRanges', () => {
	it('offers every range for five years of closes', () => {
		expect(coveredRanges(fiveYears, '2026-12-30')).toEqual(['1M', '3M', 'YTD', '1Y', '5Y']);
	});

	it('offers a young stock only the ranges its closes reach back over', () => {
		expect(coveredRanges(weekdays('2026-04-30', '2026-12-29'), '2026-12-30')).toEqual(['1M', '3M']);
	});

	it('allows a first close up to seven days after the start, this year included', () => {
		const from = (first: string) => coveredRanges(weekdays(first, '2026-12-29'), '2026-12-30');
		expect(from('2026-01-06')).toEqual(['1M', '3M', 'YTD', '1Y']);
		// Eight days after 30 December, seven after the 31st.
		expect(from('2026-01-07')).toEqual(['1M', '3M', 'YTD']);
		expect(from('2026-01-08')).toEqual(['1M', '3M']);
	});

	it('offers nothing without closes', () => {
		expect(coveredRanges({ currency: 'USD', points: [] }, '2026-12-30')).toEqual([]);
	});

	it('leaves this year out until it has a line to draw', () => {
		const s = weekdays('2022-01-03', '2026-12-31');
		expect(coveredRanges(s, '2027-01-01')).toEqual(['1M', '3M', '1Y', '5Y']);
		expect(coveredRanges(weekdays('2022-01-03', '2027-01-04'), '2027-01-05')).toContain('YTD');
	});

	it('offers no range the closes ended before', () => {
		expect(coveredRanges(weekdays('2021-12-30', '2026-11-13'), '2026-12-30')).toEqual([
			'3M',
			'YTD',
			'1Y',
			'5Y'
		]);
	});
});

describe('cutSeries', () => {
	it('starts this year at the last close on or before 31 December', () => {
		expect(cutSeries(fiveYears, 'YTD', '2026-12-30')[0].date).toBe('2025-12-31');
		const holiday = {
			...fiveYears,
			points: fiveYears.points.filter((p) => p.date !== '2025-12-31')
		};
		expect(cutSeries(holiday, 'YTD', '2026-12-30')[0].date).toBe('2025-12-30');
	});

	it('starts this year at the first close of a stock listed in January', () => {
		const s = weekdays('2026-01-05', '2026-12-29');
		expect(cutSeries(s, 'YTD', '2026-12-30')).toEqual(s.points);
	});

	it.each([
		['1M', '2026-12-30', '2026-11-30'],
		['3M', '2026-12-30', '2026-09-30'],
		['1Y', '2026-12-30', '2025-12-30'],
		['5Y', '2026-12-30', '2021-12-30'],
		// A shorter month ends the count at its last day, never in the next month.
		['1M', '2026-12-31', '2026-11-30'],
		['1M', '2026-03-31', '2026-03-02'],
		['1M', '2027-01-01', '2026-12-01']
	] as const)('cuts %s on %s from %s', (range, today, first) => {
		const cut = cutSeries(fiveYears, range, today);
		expect(cut[0].date).toBe(first);
		expect(cut.at(-1)).toEqual(fiveYears.points.at(-1));
	});

	it('changes neither the series nor its closes', () => {
		const s = { currency: 'USD', points: prices(136.6699981689453, 137.1) };
		expect(cutSeries(s, '1M', '2026-11-20')).toEqual(prices(136.6699981689453, 137.1));
	});
});

describe('yearRange', () => {
	it('reads the closes of the last 365 days only', () => {
		const s = weekdays('2024-12-02', '2026-12-29');
		const peak = { date: '2025-12-29', close: 9999 };
		const at = (date: string) => ({
			...s,
			points: s.points.map((p) => (p.date === date ? { date, close: peak.close } : p))
		});
		expect(yearRange(at('2025-12-29'), '2026-12-30')?.high).toBeLessThan(9999);
		expect(yearRange(at('2025-12-30'), '2026-12-30')?.high).toBe(9999);
		const year = s.points.filter((p) => p.date >= '2025-12-30').map((p) => p.close);
		expect(yearRange(s, '2026-12-30')).toEqual({ low: Math.min(...year), high: Math.max(...year) });
	});

	it('is unknown under 200 closes, however long the series', () => {
		const s = weekdays('2021-12-30', '2026-12-29');
		const last = (n: number) => ({ ...s, points: s.points.slice(-n) });
		expect(yearRange(last(200), '2026-12-30')).not.toBeNull();
		expect(yearRange(last(199), '2026-12-30')).toBeNull();
		expect(yearRange(s, '2027-06-30')).toBeNull();
	});
});

describe('priceAxis', () => {
	it.each([
		// No step gives 4 to 7 lines without a third of the height empty.
		[[83, 403], { min: 50, max: 450, interval: 50 }],
		[[11, 239], { min: 0, max: 250, interval: 50 }],
		[[101, 149], { min: 100, max: 150, interval: 10 }],
		[[0.4, 0.9], { min: 0.4, max: 0.9, interval: 0.1 }],
		[[118, 243], { min: 100, max: 250, interval: 50 }],
		[[100, 150], { min: 100, max: 150, interval: 10 }],
		[[1003, 1029], { min: 1000, max: 1030, interval: 10 }]
	])('around %j wastes the least', (values, axis) => {
		expect(priceAxis(values)).toEqual(axis);
	});

	it('leaves a flat line to the chart’s own axis', () => {
		expect(priceAxis([50, 50])).toEqual({});
	});

	it('holds every line of closes, on 4 to 9 grid lines', () => {
		for (let low = 0.5; low < 900; low *= 1.37)
			for (let span = 0.3; span < 900; span *= 1.61) {
				const axis = priceAxis([low, low + span]) as Required<ReturnType<typeof priceAxis>>;
				const { min, max, interval } = axis as { min: number; max: number; interval: number };
				const lines = Math.round((max - min) / interval) + 1;
				expect(min, `${low} ${span}`).toBeLessThanOrEqual(low + 1e-9);
				expect(max, `${low} ${span}`).toBeGreaterThanOrEqual(low + span - 1e-9);
				expect(lines, `${low} ${span}`).toBeGreaterThanOrEqual(4);
				expect(lines, `${low} ${span}`).toBeLessThanOrEqual(9);
			}
	});
});

describe('buyMarker', () => {
	const line = prices(118, 243, 180);

	it('marks a buy price on the scale of the line', () => {
		expect(buyMarker(line, 210)).toBe(210);
	});

	// The axis of this line runs from 100 to 250.
	it.each([
		[99.9, null],
		[100, 100],
		[250, 250],
		[250.1, null],
		[1200, null],
		[null, null],
		[Number.NaN, null]
	])('for %d is %j', (price, marker) => {
		expect(buyMarker(line, price)).toBe(marker);
	});

	it('marks nothing without a line', () => {
		expect(buyMarker([], 210)).toBeNull();
	});

	it('marks a flat line only at its own price', () => {
		expect(buyMarker(prices(50, 50), 50)).toBe(50);
		expect(buyMarker(prices(50, 50), 51)).toBeNull();
	});
});
