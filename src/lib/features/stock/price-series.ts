// The daily closes behind the stock page's chart, and what is read off them. Pure:
// the server loads five years once and the browser cuts them, so a click on a
// range asks for nothing. Dates are civil days, compared in UTC.

import { civil, DAY_MS } from '#lib/as-of.js';

export type StockRange = '1M' | '3M' | 'YTD' | '1Y' | '5Y';

export interface PriceSeries {
	/** Of the closes; null when the source names none. */
	currency: string | null;
	/** Oldest first; `date` is "2026-12-30". */
	points: { date: string; close: number }[];
}

const RANGES: readonly StockRange[] = ['1M', '3M', 'YTD', '1Y', '5Y'];

/** How late the first close may be and still count as the start of a range. */
const START_SLACK_DAYS = 7;

/** The fewest closes a year's low and high are read from. */
const YEAR_MIN_POINTS = 200;

const time = (day: string): number => {
	const { y, m, d } = civil(day);
	return Date.UTC(y, m - 1, d);
};
const isoDay = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** The day `months` before `today`, or the last day of a month too short for it. */
function monthsBefore(today: string, months: number): string {
	const { y, m, d } = civil(today);
	const lastDay = new Date(Date.UTC(y, m - months, 0)).getUTCDate();
	return isoDay(Date.UTC(y, m - 1 - months, Math.min(d, lastDay)));
}

/** The first day of a range. This year is measured from the last close of the year before. */
function rangeStart(range: StockRange, today: string): string {
	switch (range) {
		case '1M':
			return monthsBefore(today, 1);
		case '3M':
			return monthsBefore(today, 3);
		case 'YTD':
			return `${civil(today).y - 1}-12-31`;
		case '1Y':
			return monthsBefore(today, 12);
		case '5Y':
			return monthsBefore(today, 60);
	}
}

/**
 * The ranges the closes reach back over and have a line for. On the first days
 * of January this year is a single close, so it is not offered yet.
 */
export function coveredRanges(s: PriceSeries, today: string): StockRange[] {
	const first = s.points.at(0);
	if (!first) return [];
	return RANGES.filter(
		(range) =>
			(time(first.date) - time(rangeStart(range, today))) / DAY_MS <= START_SLACK_DAYS &&
			cutSeries(s, range, today).length > 1
	);
}

/** The closes of a range, untouched. */
export function cutSeries(s: PriceSeries, range: StockRange, today: string): PriceSeries['points'] {
	const start = rangeStart(range, today);
	if (range !== 'YTD') return s.points.filter((p) => p.date >= start);
	return s.points.slice(
		Math.max(
			0,
			s.points.findLastIndex((p) => p.date <= start)
		)
	);
}

/** The lowest and highest close of the last 365 days; null when there are too few to say. */
export function yearRange(s: PriceSeries, today: string): { low: number; high: number } | null {
	const from = isoDay(time(today) - 365 * DAY_MS);
	const closes = s.points.filter((p) => p.date >= from).map((p) => p.close);
	if (closes.length < YEAR_MIN_POINTS) return null;
	return { low: Math.min(...closes), high: Math.max(...closes) };
}

/** The most grid lines of a price chart, and how many it may take when those waste too much. */
const MAX_LINES = 7;
const MAX_LINES_TIGHT = 9;
/** The part of the height that may stay empty before the axis takes more lines. */
const MAX_WASTE = 0.25;

/**
 * The value axis of a price line: of 4 to 7 grid lines on round steps, those whose
 * ends lie closest to the closes, and the fewest when that is a tie. {} when the
 * closes are all one.
 */
export function priceAxis(
	closes: readonly number[]
): { min: number; max: number; interval: number } | Record<string, never> {
	const low = Math.min(...closes);
	const high = Math.max(...closes);
	if (!(high > low)) return {};
	// Rounded, because 7 × 0.1 is not 0.7.
	const exact = (value: number) => Number(value.toPrecision(12));
	const power = Math.floor(Math.log10(high - low));
	let best = { min: 0, max: 0, interval: 0 };
	let waste = 1;
	for (const most of [MAX_LINES, MAX_LINES_TIGHT]) {
		// From the widest step down, so that of two equal ones the fewest lines win.
		for (const unit of [power, power - 1].map((p) => 10 ** p))
			for (const step of [5, 2.5, 2, 1].map((m) => exact(m * unit))) {
				const from = Math.floor(exact(low / step));
				const to = Math.ceil(exact(high / step));
				if (to - from < 3 || to - from >= most) continue;
				const empty = 1 - exact((high - low) / ((to - from) * step));
				if (empty >= waste) continue;
				waste = empty;
				best = { min: exact(from * step), max: exact(to * step), interval: step };
			}
		if (waste <= MAX_WASTE) break;
	}
	return best;
}

/**
 * The buy price when it fits on the scale the line has anyway. One far off it,
 * such as a price from before a split, would flatten the line, so it is left out.
 */
export function buyMarker(points: PriceSeries['points'], buyPrice: number | null): number | null {
	if (buyPrice === null || points.length === 0) return null;
	const closes = points.map((p) => p.close);
	// A flat line has no scale of its own.
	const { min, max } = { min: closes[0], max: closes[0], ...priceAxis(closes) };
	return buyPrice >= min && buyPrice <= max ? buyPrice : null;
}
