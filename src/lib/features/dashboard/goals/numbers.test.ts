import { describe, expect, it } from 'vitest';
import fourMonths from './__fixtures__/four-months.json';
import empty from './__fixtures__/not-set-up-empty.json';
import notSetUp from './__fixtures__/not-set-up-with-goals.json';
import numbers from './__fixtures__/numbers.json';
import short from './__fixtures__/short.json';
import { askedMonths, hasRest, storedNumbers, typedSettings } from './numbers.js';
import type { MoneyPlan, MoneyPlanRealNumber } from './plan-types.js';

const plan = (fixture: unknown, real: Partial<MoneyPlanRealNumber> = {}) => {
	const p = structuredClone(fixture) as MoneyPlan;
	Object.assign(p.realNumber, real);
	return p;
};

describe('askedMonths', () => {
	it.each([
		['a whole year', plan(short), 12],
		['the counted months', plan(fourMonths), 4],
		['one month without any', plan(numbers), 1],
		[
			'one month without any, also for what was entered',
			plan(numbers, { spendingSource: 'entered' }),
			1
		],
		['a year for entered spending', plan(fourMonths, { spendingSource: 'entered' }), 12]
	])('is %s', (_name, p, months) => expect(askedMonths(p)).toBe(months));
});

describe('storedNumbers', () => {
	it('multiplies by the months, in cents', () => {
		expect(storedNumbers(plan(short), 12)).toEqual({ guess: 700, income: 39120, spending: 32952 });
		const p = plan(short, { monthlyIncome: 100.4 / 3, guess: null });
		expect(storedNumbers(p, 3)).toMatchObject({ guess: null, income: 100.4 });
	});

	it('shows the whole total that a monthly amount in cents was made of', () => {
		const p = (monthlyIncome: number) => plan(short, { monthlyIncome });
		expect(storedNumbers(p(3333.33), 12).income).toBe(40000);
		expect(storedNumbers(p(0.13), 8).income).toBe(1);
		expect(storedNumbers(p(3333.34), 12).income).toBe(40000.08);
		expect(storedNumbers(p(3333.33), 1).income).toBe(3333.33);
	});

	it('leaves what is unknown empty', () => {
		expect(storedNumbers(plan(empty), 1)).toEqual({ guess: null, income: null, spending: null });
	});
});

describe('typedSettings', () => {
	it('divides the totals, not the guess, and rounds to cents', () => {
		expect(typedSettings({ guess: 700, income: 39120, spending: 32952 }, 12)).toEqual({
			guess: 700,
			monthlyIncome: 3260,
			monthlySpending: 2746
		});
		expect(typedSettings({ income: 100 }, 12)).toEqual({ monthlyIncome: 8.33 });
	});

	it('has only what was typed, and null for an emptied field', () => {
		expect(typedSettings({ spending: null, income: undefined }, 4)).toEqual({
			monthlySpending: null
		});
	});
});

describe('hasRest', () => {
	const noMonth = (p: MoneyPlan) => ({ ...p, typicalMonth: null });
	it.each([
		['a typical month', plan(notSetUp), true],
		['a typical month with entered spending', plan(short, { spendingSource: 'entered' }), true],
		['a log of fewer than 12 months', noMonth(plan(fourMonths)), true],
		[
			'entered spending, which has the yearly costs in it',
			noMonth(plan(fourMonths, { spendingSource: 'entered' })),
			false
		],
		['no counted month', plan(numbers), false],
		['12 months and no typical month', noMonth(plan(short)), false]
	])('%s', (_name, p, rest) => expect(hasRest(p)).toBe(rest));
});
