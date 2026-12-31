// The daily closes behind the stock page's chart, and what is read off them. Pure:
// the server loads five years once and the browser cuts them, so a click on a
// range asks for nothing. Dates are civil days, compared in UTC.

import { civil, DAY_MS } from '#lib/as-of.js';
import { axisTicks } from '#lib/features/portfolio/holdings/change.js';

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

/**
 * The buy price when it fits on the scale the line has anyway. One far off it,
 * such as a price from before a split, would flatten the line, so it is left out.
 */
export function buyMarker(points: PriceSeries['points'], buyPrice: number | null): number | null {
	if (buyPrice === null || points.length === 0) return null;
	const closes = points.map((p) => p.close);
	// A flat line has no scale of its own.
	const { min, max } = { min: closes[0], max: closes[0], ...axisTicks(closes) };
	return buyPrice >= min && buyPrice <= max ? buyPrice : null;
}
