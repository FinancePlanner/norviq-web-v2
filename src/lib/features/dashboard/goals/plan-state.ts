// What the goals page says about a money plan. The server does the maths; this
// only picks the page's state, rounds, and places things on a time scale.
import { intlLocale, type AppLocale } from '#lib/money.js';
import type { GoalKind, MoneyPlan, MoneyPlanGoal, YearlyCost } from './plan-types.js';
import type { GoalPlan } from './types.js';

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

/** Whether the plan can tell when a goal is reached. */
export const knowsMoney = (plan: MoneyPlan) => !['setup', 'numbers'].includes(planState(plan));

/** The goal in the plan, null when it is not one of those it counts. */
export const planGoal = (plan: MoneyPlan | null, id: string): MoneyPlanGoal | null =>
	plan?.goals.find((goal) => goal.id.toLowerCase() === id.toLowerCase()) ?? null;

/** The savings goals with a yearly rate, by lower-case id. The plan does not tell them apart. */
export const earningInterest = (goals: GoalPlan[] | null): string[] | null =>
	goals
		?.filter((goal) => goal.kind === 'savings' && goal.expectedAnnualReturn > 0)
		.map((goal) => goal.id.toLowerCase()) ?? null;

/** The goals that still need money each month. */
export const openGoals = (plan: MoneyPlan): MoneyPlanGoal[] =>
	plan.goals.filter((goal) => !goal.complete && goal.monthlyNeed > 0);

/** How the goals that still need money share it. */
export interface Sharing {
	/** The kinds that get a fixed amount each month, whatever the order of the plan. */
	first: GoalKind[];
	/** The goals that share what those leave, by id, the nearest date first. */
	others: string[];
}

/**
 * The server pays debts, invested goals and savings with interest first. `earning` is from
 * earningInterest(). Null when nobody knows whether the savings of the plan pay interest.
 */
export function sharing(plan: MoneyPlan, earning: string[] | null): Sharing | null {
	const open = openGoals(plan);
	if (!earning && open.some((goal) => goal.kind === 'savings')) return null;
	const waits = ({ kind, id }: MoneyPlanGoal) =>
		kind === 'savings' && !earning?.includes(id.toLowerCase());
	const fixed = new Set(open.filter((goal) => !waits(goal)).map((goal) => goal.kind));
	return {
		first: (['debt', 'invest', 'savings'] as const).filter((kind) => fixed.has(kind)),
		others: open.filter(waits).map((goal) => goal.id)
	};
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

/** A whole amount as Intl prints it: halves away from zero, and never minus 0. */
function whole(value: number): number {
	return Math.sign(value) * Math.round(Math.abs(value)) || 0;
}

/** A typical month in whole units: its parts, the gap above 0 and `left` make `takeHome`. */
export interface ShownMonth {
	takeHome: number;
	fundamentals: number;
	fun: number;
	other: number;
	/** What is left as planned. */
	planned: number;
	/** What is really left. */
	real: number;
	/** planned less real. Below 0 the year keeps more than the plan. */
	gap: number;
	/** The last row: real, or planned when there is no gap to take off it. */
	left: number;
	/** The monthly income of the real number, when the budget counts on another one. */
	otherIncome: number | null;
	/** What is really left comes from entered spending. */
	entered: boolean;
	/** It comes from a whole year in the log. */
	wholeYear: boolean;
}

export interface ShownFigures {
	available: number | null;
	need: number | null;
	real: number | null;
	/** What comes on top of real: together they are available. */
	extra: number;
	/** What came in, went out and is left over all counted months. For one month left is real. */
	income: number | null;
	spent: number | null;
	yearly: number;
	left: number | null;
	guess: number | null;
	/** real less guess. */
	guessOff: number | null;
	month: ShownMonth | null;
}

/**
 * The amounts as the page prints them. A sum or a difference is made of the
 * rounded amounts beside it, so that a reader who checks it finds it right.
 */
export function shownFigures(plan: MoneyPlan): ShownFigures {
	const { realNumber } = plan;
	const known = (value: number | null) => (value === null ? null : whole(value));
	const less = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

	const available = known(plan.available);
	const state = planState(plan);
	let need = known(plan.need);
	if (available !== null && need !== null) {
		if (state === 'short') need = available + gap(plan);
		if (state === 'spare') need = available - gap(plan);
		if (state === 'exact') need = available;
	}

	const months = countedMonths(plan);
	const inTotal = (value: number | null) => (value === null ? null : whole(value * months));
	const income = inTotal(realNumber.monthlyIncome);
	let spent = inTotal(realNumber.monthlySpending);
	let yearly = inTotal(realNumber.yearlyCostsNotInSpending) ?? 0;

	const real = known(realNumber.amount);
	// What is left of one month is the real number itself, so the spending takes the rounding, or
	// the yearly costs when nothing was spent.
	if (months === 1 && income !== null && spent !== null && real !== null) {
		spent = Math.max(0, income - yearly - real);
		yearly = income - spent - real;
	}
	const guess = known(realNumber.guess);
	return {
		available,
		need,
		real,
		extra: less(available, real) ?? whole(plan.extraPerMonth),
		income,
		spent,
		yearly,
		left: less(less(income, spent), yearly),
		guess,
		guessOff: less(real, guess),
		month: shownMonth(plan, real)
	};
}

function shownMonth(plan: MoneyPlan, real: number | null): ShownMonth | null {
	const month = plan.typicalMonth;
	if (!month || real === null) return null;
	const takeHome = whole(month.takeHome);
	const fundamentals = whole(month.fundamentals);
	const fun = whole(month.fun);
	const other = whole(month.other);
	const planned = takeHome - fundamentals - fun - other;
	// With two incomes the gap would mix income with costs.
	const income = plan.realNumber.monthlyIncome;
	const otherIncome =
		income !== null && Math.abs(month.takeHome - income) > 1 ? whole(income) : null;
	const gapShown = otherIncome !== null || month.gap === 0 ? 0 : planned - real;
	return {
		takeHome,
		fundamentals,
		fun,
		other,
		planned,
		real,
		gap: gapShown,
		left: gapShown > 0 ? real : planned,
		otherIncome,
		entered: isEntered(plan),
		wholeYear: knowsTheYear(plan)
	};
}

function monthIndex(month: string): number {
	return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

export function addMonths(month: string, count: number): string {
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

	// A goal gets money this month, or later from one that is finished by then. In turn, a savings
	// goal that is never finished leaves nothing for the savings goals behind it.
	const paidNow = (goal: MoneyPlanGoal) => (goal.thisMonth ?? 0) > 0;
	const freesMoney = plan.goals.some((goal) => goal.finishMonth !== null && paidNow(goal));
	const takesAll = (goal: MoneyPlanGoal) =>
		goal.kind === 'savings' && !goal.complete && goal.finishMonth === null;
	const getsMoney = (goal: MoneyPlanGoal, i: number) => {
		const waits = plan.fundingOrder === 'nearest_first' && goal.kind === 'savings';
		return paidNow(goal) || (freesMoney && !(waits && plan.goals.slice(0, i).some(takesAll)));
	};

	// Where the goals so far are finished: a goal that gets nothing yet starts there.
	let freed = 0;
	const rows = plan.goals.map((goal, i): TimelineRow => {
		const never = goal.finishMonth === null && goal.late === true;
		// A debt's minimum payment, or a goal's growth, works without new money.
		const atOnce =
			plan.fundingOrder === 'side_by_side' ||
			goal.complete ||
			goal.kind === 'debt' ||
			goal.monthlyNeed === 0 ||
			paidNow(goal);
		// Without money there is no pace to draw.
		const paid = (plan.available ?? 0) > 0 && getsMoney(goal, i);
		const to = goal.finishMonth ? at(goal.finishMonth) : never && paid ? 1 : null;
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

/** Entered spending is an amount a month: nobody knows how many months it comes from. */
export const isEntered = (plan: MoneyPlan): boolean => plan.realNumber.spendingSource === 'entered';

/** How many months of the log the spending comes from. */
export const loggedMonths = ({ realNumber }: MoneyPlan): number =>
	realNumber.spendingSource === 'recorded' ? realNumber.monthsUsed.length : 0;

/** Whether the real number is about a whole year of spending. */
export const knowsTheYear = (plan: MoneyPlan): boolean => loggedMonths(plan) === 12;

/** How many months the income and spending totals stand for. */
export const countedMonths = (plan: MoneyPlan): number =>
	isEntered(plan) ? 1 : Math.max(1, plan.realNumber.monthsUsed.length);

const EMERGENCY_MONTHS = 3;

/** Three months of spending, null when that is not known. */
export const emergencyPrice = (plan: MoneyPlan | null): number | null =>
	Math.round(EMERGENCY_MONTHS * (plan?.realNumber.monthlySpending ?? 0)) || null;

/** The month the server worked out the plan in. */
export function planMonth(plan: MoneyPlan): string {
	return new Date(plan.calculatedAt).toISOString().slice(0, 7);
}

/** Whether the open month had begun when the server worked out the plan. */
export function monthStarted(plan: MoneyPlan): boolean {
	return planMonth(plan) >= plan.openMonth;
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

/** The largest amount the server takes. */
export const MAX_AMOUNT = 1_000_000_000_000;

/** An amount from a number field, null when it is empty, below 0 or finer than cents. */
export function typedAmount(text: string): number | null {
	if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(text)) return null;
	const value = Number(text);
	return value <= MAX_AMOUNT ? value : null;
}

/** Yearly costs by month, starting after the given one: its own costs come last. */
export function costsFrom(costs: YearlyCost[], month: string): YearlyCost[] {
	const away = (cost: YearlyCost) => (cost.month - Number(month.slice(5, 7)) + 11) % 12;
	return costs.toSorted((a, b) => away(a) - away(b));
}

/**
 * What a year costs beyond the named yearly costs, 0 when the typical month shows no such row.
 * Entered spending says nothing about a year.
 */
export function costsNotFound(plan: MoneyPlan): number {
	const shown = !isEntered(plan) && (shownFigures(plan).month?.gap ?? 0) > 0;
	return shown ? Math.max(0, whole((plan.typicalMonth?.notFound ?? 0) * 12)) : 0;
}

/** Whether only a new date for the goal helps against this refusal. */
export function isDateRefusal(problem: string): boolean {
	return [
		"This goal's date has passed. Choose a new date first.",
		'Target date must be in the future'
	].includes(problem);
}

/** The goal the dials start with: the first late one, else the last by date. */
export function dialGoal(plan: MoneyPlan): MoneyPlanGoal | undefined {
	const unfinished = plan.goals.filter((goal) => !goal.complete);
	return unfinished.find((goal) => goal.late) ?? unfinished.at(-1);
}

export interface DialRange {
	min: number;
	max: number;
	step: number;
	/** Today's value. It can be between two steps, or before a date that has passed. */
	value: number;
}

export interface DialRanges {
	/** The money added each month on top of the real number. */
	money: DialRange;
	/** In the goal's own currency, null for a debt. */
	price: DialRange | null;
	/** In months after planMonth(). */
	date: DialRange;
}

const PRICE_STEP = 50;
const MIN_DIAL_MONTHS = 60;
/** Room to move, also when nothing is needed or the price is below the first step. */
const MIN_DIAL_STEPS = 10;

/** Where the dials can go. Made from the saved plan, so that a scale stays put while dragging. */
export function dialRanges(plan: MoneyPlan, goal: MoneyPlanGoal): DialRanges {
	const more = Math.max(2 * (plan.extraToCover ?? 0), (plan.need ?? 0) / 2);
	const highest = Math.max(2 * goal.targetAmount, goal.highestPrice ?? 0);
	const now = planMonth(plan);
	const left = monthsBetween(now, goal.targetMonth);
	const earliest = goal.earliestMonth === null ? 0 : monthsBetween(now, goal.earliestMonth);
	return {
		money: {
			min: 0,
			max: Math.max(MIN_DIAL_STEPS, Math.ceil(plan.extraPerMonth + more)),
			step: 1,
			value: plan.extraPerMonth
		},
		price:
			goal.kind === 'debt'
				? null
				: {
						min: PRICE_STEP,
						max: Math.max(MIN_DIAL_STEPS + 1, Math.ceil(highest / PRICE_STEP)) * PRICE_STEP,
						step: PRICE_STEP,
						value: goal.targetAmount
					},
		date: {
			min: 1,
			max: Math.max(MIN_DIAL_MONTHS, 2 * left, earliest + 12),
			step: 1,
			value: left
		}
	};
}

/** Where a mark stands on a scale, from 0 to 1. Null when it is not on it. */
export function markAt(range: DialRange, mark: number | null): number | null {
	if (mark === null || mark < range.min || mark > range.max || range.max <= range.min) return null;
	return (mark - range.min) / (range.max - range.min);
}

/** The server saves no other change to a goal whose date is over. */
export function needsNewDate(plan: MoneyPlan, goal: MoneyPlanGoal): boolean {
	return goal.datePassed || goal.targetMonth < planMonth(plan);
}

/** Where one dial alone covers everything. Null when no value of it does. */
export interface DialMarks {
	extra: number | null;
	price: number | null;
	month: string | null;
}

/** The server's marks for a goal, null when everything is covered already. */
export function dialMarks(plan: MoneyPlan, goalId: string): DialMarks | null {
	const state = planState(plan);
	if (state === 'exact' || state === 'spare') return null;
	const goal = plan.goals.find((g) => g.id === goalId);
	const next = addMonths(planMonth(plan), 1);
	const earliest = goal?.earliestMonth ?? null;
	return {
		// In whole units, as the dial sends it.
		extra: plan.extraToCover === null ? null : Math.ceil(plan.extraPerMonth + plan.extraToCover),
		price: goal?.highestPrice ?? null,
		// The month that is open can be over already: the server takes no date before now.
		month: earliest !== null && earliest < next ? next : earliest
	};
}
