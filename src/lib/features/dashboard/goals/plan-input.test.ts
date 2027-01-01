import { describe, expect, it } from 'vitest';
import short from './__fixtures__/short.json';
import type { MoneyPlan } from './plan-types.js';
import { goalUpdate, settingsInput } from './plan-input.js';
import type { GoalPlan } from './types.js';

const plan = () => structuredClone(short) as unknown as MoneyPlan;

const goal = (change: Partial<GoalPlan> = {}): GoalPlan => ({
	id: '11111111-1111-4111-8111-111111111111',
	name: 'House',
	portfolioListId: '22222222-2222-4222-8222-222222222222',
	goalType: 'home_purchase',
	targetAmount: 20000,
	targetDate: '2029-12-01',
	baseCurrency: 'EUR',
	startingCapital: 1000,
	monthlyContribution: 100,
	annualContributionGrowth: 0.01,
	inflationAssumption: 0.02,
	riskProfile: 'moderate',
	expectedAnnualReturn: 0.06,
	status: 'active',
	kind: 'invest',
	portfolioAllocations: [
		{
			id: '33333333-3333-4333-8333-333333333333',
			portfolioListId: '22222222-2222-4222-8222-222222222222',
			allocationPercentage: 50
		}
	],
	expenseCategoryLinks: null,
	createdAt: '2026-01-01T00:00:00Z',
	updatedAt: '2026-01-02T00:00:00Z',
	...change
});

describe('settingsInput', () => {
	const sources = (
		income: 'budget' | 'entered' | null,
		spending: 'recorded' | 'entered' | null
	) => {
		const p = plan();
		Object.assign(p.realNumber, {
			incomeSource: income,
			monthlyIncome: 3000,
			spendingSource: spending,
			monthlySpending: 2000,
			guess: 700
		});
		p.extraPerMonth = 50;
		return p;
	};

	it('always has the currency, guess, extra and order', () => {
		expect(settingsInput(sources('budget', 'recorded'), {})).toEqual({
			currency: 'EUR',
			guess: 700,
			extraPerMonth: 50,
			fundingOrder: 'nearest_first'
		});
	});

	it('sends the income and spending only when they were entered', () => {
		expect(settingsInput(sources('entered', 'recorded'), {})).toMatchObject({
			monthlyIncome: 3000
		});
		expect(settingsInput(sources('entered', 'recorded'), {})).not.toHaveProperty('monthlySpending');
		expect(settingsInput(sources('budget', 'entered'), {})).toMatchObject({
			monthlySpending: 2000
		});
		expect(settingsInput(sources('budget', 'entered'), {})).not.toHaveProperty('monthlyIncome');
	});

	it('takes the change, also a null that clears', () => {
		expect(
			settingsInput(sources('budget', 'entered'), {
				monthlyIncome: 3100,
				monthlySpending: null,
				guess: null
			})
		).toMatchObject({ monthlyIncome: 3100, monthlySpending: null, guess: null });
	});
});

describe('settingsInput without a value', () => {
	it('keeps what is stored', () => {
		const p = plan();
		p.realNumber.guess = 700;
		expect(settingsInput(p, { guess: undefined }).guess).toBe(700);
	});
});

describe('goalUpdate', () => {
	it('keeps every field and leaves out what is read only', () => {
		expect(goalUpdate(goal(), { targetAmount: 25000 })).toEqual({
			name: 'House',
			goalType: 'home_purchase',
			targetAmount: 25000,
			targetDate: '2029-12-01',
			baseCurrency: 'EUR',
			startingCapital: 1000,
			monthlyContribution: 100,
			annualContributionGrowth: 0.01,
			inflationAssumption: 0.02,
			riskProfile: 'moderate',
			// Left out, the server would put the risk profile's default in its place.
			expectedAnnualReturn: 0.06,
			status: 'active',
			kind: 'invest',
			portfolioAllocations: goal().portfolioAllocations,
			expenseCategoryLinks: []
		});
	});

	it('keeps the stored value where the change has none', () => {
		expect(goalUpdate(goal(), { targetAmount: undefined }).targetAmount).toBe(20000);
	});

	it('reads a goal without a kind as invested', () => {
		expect(goalUpdate(goal({ kind: undefined }), {}).kind).toBe('invest');
	});

	it.each(['savings', 'debt'] as const)('gives a %s goal no portfolios', (kind) => {
		expect(goalUpdate(goal({ kind }), {}).portfolioAllocations).toEqual([]);
	});

	it('sends a debt balance only when it is changed', () => {
		const debt = goal({
			kind: 'debt',
			debtAnnualRate: 0.2,
			debtMinimumPayment: 60,
			debtBalance: 2400
		});
		const kept = goalUpdate(debt, {});
		expect(kept).toMatchObject({ debtAnnualRate: 0.2, debtMinimumPayment: 60 });
		expect(kept).not.toHaveProperty('debtBalance');
		expect(goalUpdate(debt, { debtBalance: 2000 }).debtBalance).toBe(2000);
	});
});
