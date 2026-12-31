import { describe, expect, it } from 'vitest';
import belowZero from './__fixtures__/belowZero.json';
import close from './__fixtures__/close.json';
import debt from './__fixtures__/debt.json';
import exact from './__fixtures__/exact.json';
import fourMonths from './__fixtures__/four-months.json';
import leftOut from './__fixtures__/left-out.json';
import mixedCurrencies from './__fixtures__/mixed-currencies.json';
import noGoals from './__fixtures__/noGoals.json';
import notSetUpEmpty from './__fixtures__/not-set-up-empty.json';
import notSetUpWithGoals from './__fixtures__/not-set-up-with-goals.json';
import numbers from './__fixtures__/numbers.json';
import short from './__fixtures__/short.json';
import sideBySide from './__fixtures__/side-by-side.json';
import spare from './__fixtures__/spare.json';
import type { MoneyPlan, MoneyPlanClosedMonth, MoneyPlanGoal } from './plan-types.js';
import type { GoalPlan } from './types.js';
import {
	costsFrom,
	costsNotFound,
	countedMonths,
	dialGoal,
	dialMarks,
	dialRanges,
	earningInterest,
	gap,
	lastDay,
	leftToLog,
	markAt,
	monthLabel,
	monthsBetween,
	monthStarted,
	needsNewDate,
	planState,
	sharing,
	shownFigures,
	timeline,
	typedAmount
} from './plan-state.js';

// The fixtures are real server answers for an invented user. JSON widens the
// enums to string, so they are cast here once.
const plan = (fixture: unknown) => structuredClone(fixture) as MoneyPlan;
const closed = close as unknown as MoneyPlanClosedMonth;

const fixtures = {
	short,
	spare,
	exact,
	belowZero,
	numbers,
	noGoals,
	'not-set-up-with-goals': notSetUpWithGoals,
	'not-set-up-empty': notSetUpEmpty,
	'four-months': fourMonths,
	debt,
	'mixed-currencies': mixedCurrencies,
	'left-out': leftOut,
	'side-by-side': sideBySide,
	close: closed.plan
};

/** The short plan with its first goals changed. */
function shortWith(...goals: Partial<MoneyPlanGoal>[]): MoneyPlan {
	const p = plan(short);
	goals.forEach((change, i) => Object.assign(p.goals[i], change));
	return p;
}

describe('who gets the money first', () => {
	/** The short plan with these goals. */
	const goalsOf = (...goals: Partial<MoneyPlanGoal>[]) => {
		const p = plan(short);
		p.goals = goals.map((goal, i) => ({ ...p.goals[0], id: `G${i}`, monthlyNeed: 100, ...goal }));
		return p;
	};

	it('a savings goal with a yearly rate earns interest', () => {
		const goal = (id: string, kind: string | undefined, expectedAnnualReturn: number) =>
			({ id, kind, expectedAnnualReturn }) as GoalPlan;
		const goals = [
			goal('A', 'savings', 0.02),
			goal('B', 'savings', 0),
			goal('C', 'invest', 0.06),
			goal('D', undefined, 0.06),
			goal('E', 'debt', 0)
		];
		expect(earningInterest(goals)).toEqual(['a']);
		expect(earningInterest(null)).toBeNull();
	});

	it.each<[string, Partial<MoneyPlanGoal>[], string[] | null, ReturnType<typeof sharing>]>([
		['savings only', [{}, {}], [], { first: [], others: ['G0', 'G1'] }],
		[
			'each kind once, in one order',
			[{}, { kind: 'savings' }, { kind: 'invest' }, { kind: 'debt' }, { kind: 'debt' }],
			['g0'],
			{ first: ['debt', 'invest', 'savings'], others: ['G1'] }
		],
		[
			'not one that needs nothing',
			[{ kind: 'debt', monthlyNeed: 0 }, { kind: 'invest', complete: true }, {}],
			[],
			{ first: [], others: ['G2'] }
		],
		['nobody knows about the interest', [{}, { kind: 'debt' }], null, null],
		['no savings to know it of', [{ kind: 'debt' }], null, { first: ['debt'], others: [] }]
	])('%s', (_, goals, earning, expected) => {
		expect(sharing(goalsOf(...goals), earning)).toEqual(expected);
	});
});

describe('planState', () => {
	it.each([
		['short', 'short'],
		['spare', 'spare'],
		['exact', 'exact'],
		['belowZero', 'belowZero'],
		['numbers', 'numbers'],
		['noGoals', 'noGoals'],
		['not-set-up-with-goals', 'setup'],
		['not-set-up-empty', 'setup'],
		['four-months', 'short'],
		['debt', 'short'],
		['mixed-currencies', 'spare'],
		['left-out', 'spare'],
		['side-by-side', 'short'],
		['close', 'short']
	] as const)('%s is %s', (name, state) => {
		expect(planState(plan(fixtures[name]))).toBe(state);
	});

	it('takes the first match', () => {
		const p = plan(belowZero);
		p.isSetUp = false;
		p.needs = ['income'];
		expect(planState(p)).toBe('setup');
		p.isSetUp = true;
		expect(planState(p)).toBe('numbers');
		p.needs = [];
		p.need = null;
		expect(planState(p)).toBe('belowZero');
		p.available = 0;
		expect(planState(p)).toBe('belowZero');
	});
});

describe('gap', () => {
	it('is the whole units short, to spare or below zero', () => {
		expect(plan(short)).toMatchObject({
			available: 514,
			coveragePercent: 74,
			extraToCover: 181
		});
		expect(Math.round(plan(short).need!)).toBe(694);
		expect(gap(plan(short))).toBe(180);
		expect(gap(plan(spare))).toBe(120);
		expect(gap(plan(exact))).toBe(0);
		expect(gap(plan(belowZero))).toBe(120);
	});

	it('is never 0 when short or below zero', () => {
		const p = plan(short);
		p.difference = -0.3;
		expect(gap(p)).toBe(1);
		const q = plan(belowZero);
		q.available = 0;
		expect(gap(q)).toBe(1);
	});
});

describe('months', () => {
	it('labels a month in the app locale', () => {
		expect(monthLabel('2027-10', 'en')).toBe('Oct 2027');
		expect(monthLabel('2027-10', 'pt-PT')).toBe('out. 2027');
		expect(monthLabel('2028-01', 'en')).toBe('Jan 2028');
	});

	it('counts the months from one to another', () => {
		expect(monthsBetween('2027-01', '2027-01')).toBe(0);
		expect(monthsBetween('2027-11', '2028-02')).toBe(3);
		expect(monthsBetween('2028-02', '2027-11')).toBe(-3);
	});

	it('finds the last day', () => {
		expect(lastDay('2028-02')).toBe('2028-02-29');
		expect(lastDay('2027-02')).toBe('2027-02-28');
		expect(lastDay('2027-12')).toBe('2027-12-31');
	});
});

describe('timeline', () => {
	// The short plan opens in 2027-01: Japan is due 2027-12 and finishes
	// 2027-10, the kitchen is due 2029-12 and finishes 2031-01.
	it('starts the second goal where the first finishes', () => {
		const { rows } = timeline(plan(short));
		expect(rows).toEqual([
			{
				id: short.goals[0].id,
				from: 0,
				to: 10 / 60,
				lateFrom: null,
				date: 12 / 60,
				never: false
			},
			{
				id: short.goals[1].id,
				from: 10 / 60,
				to: 49 / 60,
				lateFrom: 36 / 60,
				date: 36 / 60,
				never: false
			}
		]);
	});

	it('marks each January', () => {
		expect(timeline(plan(short)).ticks).toEqual([
			{ month: '2027-01', at: 0 },
			{ month: '2028-01', at: 12 / 60 },
			{ month: '2029-01', at: 24 / 60 },
			{ month: '2030-01', at: 36 / 60 },
			{ month: '2031-01', at: 48 / 60 }
		]);
		const p = plan(short);
		p.openMonth = '2027-03';
		expect(timeline(p).ticks[0]).toEqual({ month: '2028-01', at: 10 / 60 });
	});

	it('starts every goal at once side by side', () => {
		expect(timeline(plan(sideBySide)).rows.map((r) => r.from)).toEqual([0, 0]);
	});

	it('starts a debt at once', () => {
		const p = plan(debt);
		const i = p.goals.findIndex((g) => g.kind === 'debt');
		expect(i).toBeGreaterThan(0);
		expect(timeline(p).rows[i].from).toBe(0);
	});

	it.each([
		['before', '2027-12', 12 / 60],
		['after', '2028-06', 18 / 60]
	])('starts a debt that gets nothing at once, finishing %s the goal ahead', (_, month, to) => {
		const p = plan(debt);
		Object.assign(p.goals[1], { thisMonth: 0, monthlyNeed: 0, finishMonth: month });
		expect(p.goals[1].kind).toBe('debt');
		expect(timeline(p).rows[1]).toMatchObject({ from: 0, to });
	});

	it('starts a goal that needs nothing a month at once', () => {
		const [, row] = timeline(shortWith({}, { monthlyNeed: 0 })).rows;
		expect(row).toMatchObject({ from: 0, to: 49 / 60 });
	});

	it.each([
		['together with', '2027-10', 9 / 60, 10 / 60],
		['before', '2027-06', 5 / 60, 6 / 60]
	])('keeps a month of bar for a goal that finishes %s the one ahead', (_, month, from, to) => {
		const [, row] = timeline(shortWith({}, { finishMonth: month, late: false })).rows;
		expect(row).toMatchObject({ from, to });
	});

	it('does not stretch the scale for a finish far past every date', () => {
		const { ticks, rows } = timeline(shortWith({}, { finishMonth: '2107-01' }));
		expect(ticks.map((t) => t.at)).toEqual([0, 12 / 60, 24 / 60, 36 / 60, 48 / 60]);
		expect(rows[1]).toMatchObject({ to: 1, lateFrom: 36 / 60, date: 36 / 60, never: false });
	});

	// The last date is 2029-12, payment 36: 120 months on is payment 156.
	it.each([
		['2039-12', 36 / 156],
		['2040-01', 36 / 60]
	])('follows a finish in %s up to 120 months past the last date', (month, date) => {
		const [, row] = timeline(shortWith({}, { finishMonth: month })).rows;
		expect(row).toMatchObject({ to: 1, date });
	});

	it.each([
		['never finishes', '2036-12', null, 120 / 132],
		['finishes far past the scale', '2031-12', '2107-01', 60 / 72]
	])('adds a year when a goal due in the last month %s', (_, target, finish, date) => {
		const change = { targetMonth: target, finishMonth: finish, late: true };
		const [, row] = timeline(shortWith({}, change)).rows;
		expect(row).toMatchObject({ to: 1, date, lateFrom: date });
	});

	it('keeps a month of bar for a goal that never finishes behind a full scale', () => {
		const p = shortWith({ finishMonth: '2107-01' }, { finishMonth: null, late: true });
		expect(timeline(p).rows[1]).toMatchObject({ from: 59 / 60, to: 1, never: true });
	});

	it('draws a goal that never finishes to the end', () => {
		const [, row] = timeline(shortWith({}, { finishMonth: null, late: true })).rows;
		expect(row).toMatchObject({ never: true, from: 10 / 60, to: 1, lateFrom: 36 / 60 });
	});

	it('starts a debt at once also when no money is left for it', () => {
		const second = (kind: 'debt' | 'savings') =>
			timeline(shortWith({}, { kind, monthlyNeed: 160, thisMonth: 0 })).rows[1];
		expect(second('debt').from).toBe(0);
		expect(second('savings').from).toBeGreaterThan(0);
	});

	it.each([
		['nothing is left', -120],
		['exactly nothing is left', 0],
		['the money is unknown', null]
	])('has no bar for a goal without money: %s', (_, available) => {
		const p = shortWith(
			{ finishMonth: null, late: available === null ? null : true, thisMonth: null },
			{ kind: 'debt', monthlyNeed: 0, finishMonth: '2028-03', late: false, thisMonth: 0 }
		);
		p.available = available;
		const [unpaid, debtRow] = timeline(p).rows;
		expect(unpaid).toMatchObject({ from: 0, to: 0, lateFrom: null, date: 12 / 60 });
		// The payment the reader makes already clears it.
		expect(debtRow).toMatchObject({ from: 0, to: 15 / 60 });
	});

	const paid = { finishMonth: null, late: true, thisMonth: 514 };
	const unpaid = { finishMonth: null, late: true, thisMonth: 0 };

	it('has no bar for a goal that never gets money while another one does', () => {
		const p = shortWith(paid, unpaid);
		const [first, second] = timeline(p).rows;
		expect(first).toMatchObject({ from: 0, to: 1, never: true });
		expect(second).toMatchObject({ lateFrom: null, date: 36 / 60, never: true });
		expect(second.to).toBe(second.from);
		p.fundingOrder = 'side_by_side';
		expect(timeline(p).rows[1]).toMatchObject({ from: 0, to: 0, lateFrom: null });
	});

	it('has no bar behind a goal that takes everything, also when a debt is cleared', () => {
		const p = shortWith({ ...paid, thisMonth: 400 }, unpaid);
		const cleared = { kind: 'debt', finishMonth: '2027-10', late: false, thisMonth: 114 } as const;
		p.goals.push({ ...p.goals[1], ...cleared, id: 'debt' });
		const [, row, debtRow] = timeline(p).rows;
		expect(row.to).toBe(row.from);
		expect(debtRow).toMatchObject({ from: 0, to: 10 / 60 });
	});

	it('has no bar for a complete goal', () => {
		const done = { complete: true, finishMonth: null, late: false, thisMonth: 0 };
		const [first, second] = timeline(shortWith(done)).rows;
		expect(first).toMatchObject({ from: 0, to: 0, lateFrom: null, never: false });
		expect(second.from).toBe(0);
	});

	it('is late all along when the date is before the open month', () => {
		const [row] = timeline(shortWith({ targetMonth: '2026-06', late: true })).rows;
		expect(row).toMatchObject({ date: 0, lateFrom: 0 });
	});

	it('keeps at most 6 ticks for a goal 40 years away', () => {
		const { ticks, rows } = timeline(shortWith({}, { targetMonth: '2066-12', late: false }));
		expect(ticks.length).toBeLessThanOrEqual(6);
		expect(ticks.length).toBeGreaterThan(1);
		expect(rows[1].date).toBe(1);
	});

	it.each(Object.entries(fixtures))('stays between 0 and 1 for %s', (_, fixture) => {
		const { ticks, rows } = timeline(plan(fixture));
		const positions = [
			...ticks.map((t) => t.at),
			...rows.flatMap((r) => [r.from, r.to, r.date, r.lateFrom ?? 0])
		];
		for (const at of positions) {
			expect(at).toBeGreaterThanOrEqual(0);
			expect(at).toBeLessThanOrEqual(1);
		}
		for (const row of rows) expect(row.from).toBeLessThanOrEqual(row.to);
	});
});

/** The short plan with other money and needs, in cents. */
function money(available: number, need: number): MoneyPlan {
	const p = plan(short);
	const coveragePercent = Math.min(100, Math.floor((available / need) * 100));
	return Object.assign(p, { available, need, difference: available - need, coveragePercent });
}

function real(change: Partial<MoneyPlan['realNumber']>, fixture: unknown = short): MoneyPlan {
	const p = plan(fixture);
	Object.assign(p.realNumber, change);
	return p;
}

describe('shownFigures', () => {
	it.each([
		['short', 514, 694.44, { need: 694, gap: 180, available: 514 }],
		['short with cents', 514.6, 694.44, { need: 695, gap: 180, available: 515 }],
		['a little short', 694.4, 694.44, { need: 695, gap: 1, available: 694 }],
		['exact', 694.5, 694.44, { need: 695, gap: 0, available: 695 }],
		['spare', 814, 694.44, { need: 694, gap: 120, available: 814 }],
		['spare with cents', 814.4, 694.6, { need: 694, gap: 120, available: 814 }]
	])('need, gap and money agree: %s', (_, available, need, expected) => {
		const p = money(available, need);
		const shown = shownFigures(p);
		expect({ need: shown.need, gap: gap(p), available: shown.available }).toEqual(expected);
	});

	it('the rows of the year add up', () => {
		const p = real(
			{
				monthlyIncome: 1000.13,
				monthlySpending: 700.13,
				yearlyCostsNotInSpending: 10.13,
				amount: 289.87
			},
			fourMonths
		);
		// Rounded alone: 4001 (4000.52), 2801 (2800.52), 41 (40.52) and 1159 (1159.48).
		const { income, spent, yearly, left, real: average } = shownFigures(p);
		expect({ income, spent, yearly, left, average }).toEqual({
			income: 4001,
			spent: 2801,
			yearly: 41,
			left: 1159,
			average: 290
		});
		p.realNumber.monthlySpending = 700.12;
		p.realNumber.yearlyCostsNotInSpending = 10.12;
		const again = shownFigures(p);
		expect(again.left).toBe(again.income! - again.spent! - again.yearly);
	});

	it.each([
		['down', 1000.4, 700.6, null, 299.8, [1000, 700, 0, 300]],
		['up', 1000.5, 700.4, 0, 300.1, [1001, 701, 0, 300]],
		['below zero', 2000.4, 2120.6, 0, -120.2, [2000, 2120, 0, -120]],
		['with yearly costs', 1000.4, 600.6, 100.4, 299.4, [1000, 601, 100, 299]]
	])(
		'what is left of one month is the real number, and the rows add up: %s',
		(_, monthlyIncome, monthlySpending, yearlyCostsNotInSpending, amount, expected) => {
			const one = { monthlyIncome, monthlySpending, yearlyCostsNotInSpending, amount };
			const {
				income,
				spent,
				yearly,
				left,
				real: shown
			} = shownFigures(real({ ...one, spendingSource: 'entered' }));
			expect([income, spent, yearly, left]).toEqual(expected);
			expect(left).toBe(shown);
			expect(income! - spent! - yearly).toBe(left);
		}
	);

	it('what was spent in one month is never below 0: the yearly costs take the rounding', () => {
		const p = real({
			monthlyIncome: 100.4,
			monthlySpending: 0.2,
			yearlyCostsNotInSpending: 10.5,
			amount: 89.7,
			monthsUsed: ['2026-11']
		});
		expect(shownFigures(p)).toMatchObject({ income: 100, spent: 0, yearly: 10, left: 90 });
	});

	it.each([
		[699.6, 514.4, 700, 514, -186],
		[514.4, 513.6, 514, 514, 0],
		[-0.5, 0.4, -1, 0, 1]
	])('a guess of %s against %s', (guess, amount, shownGuess, shownReal, guessOff) => {
		const shown = shownFigures(real({ guess, amount }));
		expect(shown).toMatchObject({ guess: shownGuess, real: shownReal, guessOff });
	});

	it('money on top is added to what is shown', () => {
		const p = real({ amount: 514.4 });
		Object.assign(p, { extraPerMonth: 300, available: 814.4 });
		expect(shownFigures(p)).toMatchObject({ real: 514, extra: 300, available: 814 });
	});

	it.each([
		['cents that round up', 514.5, 180.5, 180],
		['cents that round down', 514.4, 180.3, 181],
		['below zero', -100.4, 181, 181],
		['no money on top', 514.4, 0, 0]
	])('what is really there and the extra make what there is: %s', (_, amount, extra, expected) => {
		const p = real({ amount });
		Object.assign(p, { extraPerMonth: extra, available: amount + extra });
		const shown = shownFigures(p);
		expect(shown.extra).toBe(expected);
		expect(shown.real! + shown.extra).toBe(shown.available);
	});

	it.each([
		['costs that come once', { other: 0 }, 514, { gap: 250, left: 514 }],
		['with other costs', { other: 64.4 }, 514, { other: 64, gap: 186, left: 514 }],
		['with cents', { fundamentals: 1746.4, fun: 750.4 }, 513.5, { gap: 250, left: 514 }],
		['the same as planned', { other: 0 }, 764.4, { gap: 0, left: 764 }],
		['more than planned', { other: 0 }, 900, { gap: -136, left: 764 }],
		['more, with other costs', { other: 64 }, 900, { gap: -200, left: 700 }],
		['below zero', { other: 0 }, -120.5, { gap: 885, left: -121 }]
	])('a typical month adds up to the take-home: %s', (_, change, amount, expected) => {
		const p = real({ amount });
		Object.assign(p.typicalMonth!, change);
		const month = shownFigures(p).month!;
		expect(month).toMatchObject(expected);
		expect(month.fundamentals + month.fun + month.other + Math.max(0, month.gap) + month.left).toBe(
			month.takeHome
		);
	});

	it('a gap of 0 from the server is no gap, whatever rounding makes of it', () => {
		const p = real({ amount: 500.5, monthlyIncome: 1001.4 });
		Object.assign(p.typicalMonth!, {
			takeHome: 1001.4,
			fundamentals: 500.9,
			fun: 0,
			other: 0,
			gap: 0
		});
		expect(shownFigures(p).month).toMatchObject({ planned: 500, real: 501, gap: 0, left: 500 });
	});

	it.each([
		[3261.5, 3262],
		[3258.9, 3259]
	])('has no gap when the year counts on another income: %s', (monthlyIncome, income) => {
		expect(shownFigures(real({ monthlyIncome })).month).toMatchObject({
			gap: 0,
			left: 764,
			otherIncome: income
		});
	});

	it('an income within 1 of the take-home is the same', () => {
		expect(shownFigures(real({ monthlyIncome: 3261 })).month).toMatchObject({
			gap: 250,
			left: 514,
			otherIncome: null
		});
	});

	it('nothing is 0, never minus 0', () => {
		const p = real({ amount: -0.4, guess: -0.2 });
		p.available = -0.3;
		const shown = shownFigures(p);
		for (const value of [shown.available, shown.real, shown.guess, shown.guessOff])
			expect(Object.is(value, 0)).toBe(true);
		expect(shownFigures(real({ amount: -0.5 })).real).toBe(-1);
	});

	it('what is unknown stays unknown', () => {
		expect(shownFigures(plan(numbers))).toMatchObject({
			available: null,
			real: null,
			income: null,
			left: null,
			guessOff: null,
			month: null
		});
	});
});

describe('the dials', () => {
	const kitchen = (p: MoneyPlan) => p.goals[1];

	it('act on the first late goal, else on the last one that is not done', () => {
		expect(dialGoal(plan(short))?.name).toBe('New kitchen');
		expect(dialGoal(plan(debt))?.name).toBe('Summer in Japan');
		expect(dialGoal(plan(spare))?.name).toBe('New kitchen');
		expect(dialGoal(shortWith({}, { complete: true }))?.name).toBe('Summer in Japan');
		expect(dialGoal(shortWith({ complete: true }, { complete: true }))).toBeUndefined();
	});

	it('run from the saved plan', () => {
		const p = plan(short);
		expect(dialRanges(p, kitchen(p))).toEqual({
			money: { min: 0, max: 362, step: 1, value: 0 },
			price: { min: 50, max: 40_000, step: 50, value: 20_000 },
			// Months after December 2026. Twice the 36 months left is the most.
			date: { min: 1, max: 72, step: 1, value: 36 }
		});
	});

	it('money goes to half of the need on top of what is added already', () => {
		const p = plan(spare);
		expect(dialRanges(p, kitchen(p)).money).toEqual({ min: 0, max: 648, step: 1, value: 300 });
	});

	it('the price goes to the highest one that is covered, on a step', () => {
		const p = shortWith({ targetAmount: 4010, highestPrice: 9300 });
		expect(dialRanges(p, p.goals[0]).price).toEqual({ min: 50, max: 9300, step: 50, value: 4010 });
		p.goals[0].highestPrice = null;
		expect(dialRanges(p, p.goals[0]).price?.max).toBe(8050);
	});

	it('always have room to move', () => {
		const p = shortWith({ targetAmount: 20, highestPrice: null });
		Object.assign(p, { need: 0, extraToCover: 0 });
		const ranges = dialRanges(p, p.goals[0]);
		expect(ranges.money).toEqual({ min: 0, max: 10, step: 1, value: 0 });
		expect(ranges.price).toEqual({ min: 50, max: 550, step: 50, value: 20 });
	});

	it.each([
		[181, 0.5],
		[0, 0],
		[362, 1],
		[363, null],
		[-1, null],
		[null, null]
	])('a mark of %s is at %s of the scale', (mark, at) => {
		expect(markAt({ min: 0, max: 362, step: 1, value: 0 }, mark)).toBe(at);
	});

	it('a scale without a length has no mark', () => {
		expect(markAt({ min: 50, max: 50, step: 50, value: 50 }, 50)).toBeNull();
	});

	it.each([
		['this month', '2027-02', '2027-02-03', '2027-01', false],
		['the month that is still open but over', '2027-01', '2027-02-03', '2027-01', true],
		['before the open month', '2026-12', '2026-12-30', '2027-01', false],
		['the open month', '2027-01', '2026-12-30', '2027-01', false]
	])('a new date comes first: %s', (_, targetMonth, today, openMonth, needed) => {
		const p = shortWith({ targetMonth });
		Object.assign(p, { calculatedAt: `${today}T12:00:00Z`, openMonth });
		expect(needsNewDate(p, p.goals[0])).toBe(needed);
		p.goals[0].datePassed = true;
		expect(needsNewDate(p, p.goals[0])).toBe(true);
	});

	it('a debt has no price', () => {
		const p = plan(debt);
		expect(dialRanges(p, p.goals[1]).price).toBeNull();
	});

	it.each([
		['five years', { targetMonth: '2027-12', earliestMonth: null }, 60, 12],
		['a year past the earliest month', { earliestMonth: '2044-02' }, 218, 36],
		[
			'five years for a date that has passed',
			{ targetMonth: '2026-10', earliestMonth: null },
			60,
			-2
		]
	])('the date goes to %s', (_, change, max, value) => {
		const p = shortWith({}, change);
		expect(dialRanges(p, kitchen(p)).date).toEqual({ min: 1, max, step: 1, value });
	});

	it('the date starts next month, also while last month is still open', () => {
		const p = shortWith({}, { targetMonth: '2027-06', earliestMonth: '2027-01' });
		p.calculatedAt = '2027-02-03T12:00:00Z';
		expect(dialRanges(p, kitchen(p)).date).toMatchObject({ min: 1, value: 4 });
		expect(dialMarks(p, kitchen(p).id)?.month).toBe('2027-03');
	});

	it('are marked where everything is covered', () => {
		const p = plan(short);
		expect(dialMarks(p, kitchen(p).id)).toEqual({ extra: 181, price: 13_500, month: '2031-01' });
		expect(dialMarks(p, p.goals[0].id)).toEqual({ extra: 181, price: null, month: null });
		p.extraPerMonth = 20.5;
		expect(dialMarks(p, kitchen(p).id)?.extra).toBe(202);
	});

	it('have no marks when everything is covered', () => {
		expect(dialMarks(plan(spare), spare.goals[1].id)).toBeNull();
		expect(dialMarks(plan(exact), exact.goals[1].id)).toBeNull();
	});
});

describe('countedMonths', () => {
	it('counts the months used', () => {
		expect(countedMonths(plan(short))).toBe(12);
		expect(countedMonths(plan(fourMonths))).toBe(4);
	});

	it('is 1 when spending is entered or no month was used', () => {
		expect(countedMonths(plan(belowZero))).toBe(1);
		expect(countedMonths(plan(numbers))).toBe(1);
		const p = plan(fourMonths);
		p.realNumber.spendingSource = 'entered';
		expect(countedMonths(p)).toBe(1);
	});
});

describe('monthStarted', () => {
	it('goes by the time of the answer', () => {
		expect(monthStarted(plan(short))).toBe(false);
		expect(monthStarted(closed.plan)).toBe(false);
		const p = plan(short);
		p.calculatedAt = '2027-01-01T00:00:00Z';
		expect(monthStarted(p)).toBe(true);
		p.calculatedAt = '2026-12-31T23:59:59Z';
		expect(monthStarted(p)).toBe(false);
		p.calculatedAt = '2027-02-03T12:00:00Z';
		expect(monthStarted(p)).toBe(true);
	});
});

describe('leftToLog', () => {
	it('is what the goals still get this month', () => {
		expect(leftToLog(plan(short))).toBe(514);
		expect(leftToLog(shortWith({ loggedThisMonth: 300 }))).toBe(214);
	});

	it('is never below 0 for a goal', () => {
		expect(leftToLog(shortWith({ loggedThisMonth: 900 }))).toBe(0);
		expect(leftToLog(shortWith({}, { loggedThisMonth: 50 }))).toBe(514);
	});

	it('adds in cents', () => {
		const p = shortWith({ thisMonth: 0.3, loggedThisMonth: 0.1 }, { thisMonth: 0.1 });
		expect(leftToLog(p)).toBe(0.3);
	});

	it('is unknown while what a goal gets is unknown', () => {
		expect(leftToLog(plan(numbers))).toBeNull();
		expect(leftToLog(shortWith({}, { thisMonth: null }))).toBeNull();
	});

	it('does not wait for a complete goal', () => {
		expect(leftToLog(shortWith({}, { thisMonth: null, complete: true }))).toBe(514);
	});

	it('is 0 without goals', () => {
		expect(leftToLog(plan(noGoals))).toBe(0);
	});
});

describe('typedAmount', () => {
	it.each([
		['514', 514],
		['0', 0],
		['513.5', 513.5],
		['.05', 0.05],
		['20.', 20],
		['0.29', 0.29],
		['1000000000000', 1_000_000_000_000]
	])('reads %s', (text, value) => {
		expect(typedAmount(text)).toBe(value);
	});

	it.each(['', ' ', '-5', '1.005', '12,5', '1e3', 'ten', '1000000000001'])(
		'%j is no amount',
		(text) => {
			expect(typedAmount(text)).toBeNull();
		}
	);
});

describe('costsFrom', () => {
	const cost = (name: string, month: number) => ({
		id: name,
		name,
		amount: 1,
		currency: 'EUR',
		month
	});
	const names = (month: string) =>
		costsFrom([cost('Dec', 12), cost('Mar', 3), cost('Jun', 6), cost('Mar 2', 3)], month).map(
			(c) => c.name
		);

	it.each([
		['2026-12', ['Mar', 'Mar 2', 'Jun', 'Dec']],
		['2027-01', ['Mar', 'Mar 2', 'Jun', 'Dec']],
		['2027-02', ['Mar', 'Mar 2', 'Jun', 'Dec']],
		['2027-03', ['Jun', 'Dec', 'Mar', 'Mar 2']],
		['2027-11', ['Dec', 'Mar', 'Mar 2', 'Jun']]
	])('starts after %s', (month, expected) => {
		expect(names(month)).toEqual(expected);
	});

	it('leaves the list it was given alone', () => {
		const costs = plan(short).yearlyCosts.toReversed();
		costsFrom(costs, '2026-12');
		expect(costs.map((c) => c.month)).toEqual([12, 6, 3]);
	});
});

describe('costsNotFound', () => {
	it('is a year of the costs without a name', () => {
		expect(costsNotFound(plan(short))).toBe(1300);
	});

	it('is 0 where the typical month shows no such costs', () => {
		const none = plan(short);
		none.typicalMonth!.notFound = 0;
		expect(costsNotFound(none)).toBe(0);
		const negative = plan(short);
		negative.typicalMonth!.notFound = -20;
		expect(costsNotFound(negative)).toBe(0);
		const better = plan(short);
		better.realNumber.amount = 900;
		expect(costsNotFound(better)).toBe(0);
		const twoIncomes = plan(short);
		twoIncomes.realNumber.monthlyIncome = 3500;
		expect(costsNotFound(twoIncomes)).toBe(0);
		expect(costsNotFound(plan(numbers))).toBe(0);
		const entered = plan(short);
		entered.realNumber.spendingSource = 'entered';
		expect(costsNotFound(entered)).toBe(0);
	});
});
