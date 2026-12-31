// What the goals page says about a money plan. The server does the maths; this
// only picks the page's state, rounds, and places things on a time scale.
import { intlLocale, type AppLocale } from '#lib/money.js';
import type { MoneyPlan } from './plan-types.js';

export type PlanState = 'setup' | 'numbers' | 'belowZero' | 'noGoals' | 'short' | 'exact' | 'spare';

export function planState(plan: MoneyPlan): PlanState {
	if (!plan.isSetUp) return 'setup';
	if (plan.needs.includes('income') || plan.needs.includes('spending') || plan.available === null) {
		return 'numbers';
	}
	if (plan.available <= 0) return 'belowZero';
	if (plan.need === null) return 'noGoals';
	if (isShort(plan)) return 'short';
	return Math.round(plan.difference ?? 0) === 0 ? 'exact' : 'spare';
}

/** Coverage is rounded down by the server, so under 100 means not enough. */
function isShort(plan: MoneyPlan): boolean {
	return plan.coveragePercent !== null && plan.coveragePercent < 100;
}

/**
 * Whole units short, to spare, or missing to reach zero. At least 1 when short
 * or below zero, so the page never says "0 short".
 */
export function gap(plan: MoneyPlan): number {
	const belowZero = plan.available !== null && plan.available <= 0;
	const amount = Math.round(Math.abs((belowZero ? plan.available : plan.difference) ?? 0));
	return belowZero || isShort(plan) ? Math.max(1, amount) : amount;
}

function monthIndex(month: string): number {
	return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

function addMonths(month: string, count: number): string {
	const index = monthIndex(month) + count;
	return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Months from a to b: 0 for the same month, negative when b is earlier. */
export function monthsBetween(a: string, b: string): number {
	return monthIndex(b) - monthIndex(a);
}

/** The last day of a month, as 'YYYY-MM-DD'. */
export function lastDay(month: string): string {
	// Day 0 of the next month; Date.UTC counts months from 0.
	const end = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0);
	return new Date(end).toISOString().slice(0, 10);
}

const monthNames = new Map<AppLocale, Intl.DateTimeFormat>();

/** "Oct 2027", "out. 2027". */
export function monthLabel(month: string, locale: AppLocale): string {
	let names = monthNames.get(locale);
	if (!names) {
		// The month alone: with a year, pt-PT writes "10/2027".
		names = new Intl.DateTimeFormat(intlLocale(locale), { month: 'short', timeZone: 'UTC' });
		monthNames.set(locale, names);
	}
	return `${names.format(new Date(`${month}-01T00:00:00Z`))} ${month.slice(0, 4)}`;
}

export interface TimelineRow {
	id: string;
	from: number;
	to: number;
	/** Where the bar passes the goal's date, null when it does not. */
	lateFrom: number | null;
	date: number;
	never: boolean;
}

export interface Timeline {
	ticks: { month: string; at: number }[];
	rows: TimelineRow[];
}

const MIN_YEARS = 5;
const MAX_TICKS = 6;
/** A finish further than this past the last date is drawn at the end of the scale. */
const MAX_MONTHS_PAST_DATES = 120;

/**
 * Places the goals on a scale of whole years from the open month, at least five,
 * long enough for every date and for the finishes not too far past them.
 * A month ends where its payment is made: the open month ends at 1 / months.
 */
export function timeline(plan: MoneyPlan): Timeline {
	const payments = (month: string) => monthsBetween(plan.openMonth, month) + 1;
	const lastDate = Math.max(0, ...plan.goals.map((goal) => payments(goal.targetMonth)));
	const last = plan.goals.reduce((most, goal) => {
		const finish = goal.finishMonth ? payments(goal.finishMonth) : 0;
		return finish - lastDate > MAX_MONTHS_PAST_DATES ? most : Math.max(most, finish);
	}, lastDate);
	let years = Math.max(MIN_YEARS, Math.ceil(last / 12));
	// A goal that is late beyond the scale needs room after its date to show it.
	const noRoom = plan.goals.some(
		(goal) =>
			goal.late &&
			payments(goal.targetMonth) >= years * 12 &&
			(!goal.finishMonth || payments(goal.finishMonth) > years * 12)
	);
	if (noRoom) years += 1;
	const span = years * 12;
	const at = (month: string) => Math.min(1, Math.max(0, payments(month) / span));

	const ticks: Timeline['ticks'] = [];
	const january = (12 - (monthIndex(plan.openMonth) % 12)) % 12;
	const step = Math.ceil(years / MAX_TICKS) * 12;
	for (let offset = january; offset < span; offset += step) {
		ticks.push({ month: addMonths(plan.openMonth, offset), at: offset / span });
	}

	// Where the goals so far are finished: a goal that gets nothing yet starts there.
	let freed = 0;
	const rows = plan.goals.map((goal): TimelineRow => {
		const never = goal.finishMonth === null && goal.late === true;
		// A debt's minimum payment, or a goal's growth, works without new money.
		const atOnce =
			plan.fundingOrder === 'side_by_side' ||
			goal.complete ||
			goal.kind === 'debt' ||
			goal.monthlyNeed === 0 ||
			(goal.thisMonth ?? 0) > 0;
		const to = goal.finishMonth ? at(goal.finishMonth) : never ? 1 : null;
		let from = atOnce ? 0 : freed;
		// A bar that ends somewhere is at least the month of its last payment wide.
		// Counted in months, so that the position is exact.
		if (to !== null) from = Math.max(0, Math.min(from, (Math.round(to * span) - 1) / span));
		if (goal.finishMonth) freed = Math.max(freed, at(goal.finishMonth));
		const date = at(goal.targetMonth);
		return {
			id: goal.id,
			from,
			to: to ?? from,
			lateFrom: goal.late && to !== null ? Math.min(to, Math.max(from, date)) : null,
			date,
			never
		};
	});

	return { ticks, rows };
}

/** How many months the income and spending totals stand for. */
export function countedMonths(plan: MoneyPlan): number {
	const used = plan.realNumber.monthsUsed.length;
	return plan.realNumber.spendingSource === 'entered' || used === 0 ? 12 : used;
}

/** Whether the open month had begun when the server worked out the plan. */
export function monthStarted(plan: MoneyPlan): boolean {
	return new Date(plan.calculatedAt).toISOString().slice(0, 7) >= plan.openMonth;
}

/**
 * What the goals get this month and is not logged yet, added in cents. Null
 * while what an unfinished goal gets is unknown.
 */
export function leftToLog(plan: MoneyPlan): number | null {
	let cents = 0;
	for (const goal of plan.goals) {
		if (goal.thisMonth === null && !goal.complete) return null;
		cents += Math.max(0, Math.round(((goal.thisMonth ?? 0) - goal.loggedThisMonth) * 100));
	}
	return cents / 100;
}
