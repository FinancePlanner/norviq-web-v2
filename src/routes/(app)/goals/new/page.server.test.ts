import { isActionFailure, isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { translateLabel } from '#lib/i18n/index.js';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason = '',
		public code?: string,
		public body?: unknown
	) {
		super(reason);
	}
}
const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	isAPIError: (e: unknown) => e instanceof FakeAPIError
}));

const { load, actions } = await import('./+page.server.js');

const PLAN = 'GET /v1/financial-goals/plan';
const OVERVIEW = 'GET /v1/financial-goals/overview';
const LISTS = 'GET /v1/portfolio/lists';
const CREATE = 'POST /v1/financial-goals';
const PORTFOLIO = '44444444-4444-4444-8444-444444444444';

const free = (count: number, limit = 2) => ({
	items: [],
	activeGoalCount: count,
	activeGoalLimit: limit,
	isPro: false
});

/** Answers by "METHOD path"; an Error is thrown. */
function answer(answers: Record<string, unknown> = {}) {
	const all: Record<string, unknown> = {
		[PLAN]: structuredClone(short),
		[OVERVIEW]: free(1),
		[LISTS]: [{ id: PORTFOLIO.toUpperCase(), name: 'Growth', kind: 'personal' }],
		[CREATE]: { id: 'new' },
		...answers
	};
	apiJSON.mockImplementation((_event, method, path) => {
		const value = all[`${String(method)} ${String(path)}`];
		return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
	});
}
const calls = () => apiJSON.mock.calls.map((c) => `${String(c[1])} ${String(c[2])}`);
const created = () => apiJSON.mock.calls.filter((c) => c[1] === 'POST').map((c) => c[3]);

const session = {
	mayBeSuperseded: false,
	destroy: vi.fn<() => void>(),
	signOutForRequest: vi.fn<() => void>(),
	get: vi.fn<(key: string) => unknown>(),
	set: vi.fn<(key: string, value: unknown) => Promise<void>>()
};

/** Where it redirects to, or what it returns. */
async function outcome(run: () => unknown): Promise<unknown> {
	try {
		return await run();
	} catch (thrown) {
		if (isRedirect(thrown)) return { status: thrown.status, location: thrown.location };
		throw thrown;
	}
}

const loadPage = (query = '') =>
	outcome(() =>
		load({
			url: new URL('http://x/goals/new' + query),
			locals: { session, locale: 'en' }
		} as unknown as Parameters<typeof load>[0])
	) as Promise<Record<string, unknown>>;

const goal = {
	kind: 'savings',
	name: ' Summer in Japan ',
	goalType: 'custom',
	targetAmount: '5000',
	startingCapital: '0',
	baseCurrency: 'EUR',
	targetDate: '2027-12-31',
	interest: '0',
	status: 'active'
};
const debt = {
	kind: 'debt',
	name: 'Credit card',
	goalType: 'custom',
	targetAmount: '2400.55',
	baseCurrency: 'EUR',
	targetDate: '2027-12-31',
	interest: '18',
	debtMinimumPayment: '60',
	status: 'active'
};
const invested = {
	kind: 'invest',
	name: 'New kitchen',
	goalType: 'custom',
	targetAmount: '20000',
	startingCapital: '1500',
	baseCurrency: 'USD',
	targetDate: '2035-06-30',
	portfolioId: PORTFOLIO,
	allocationPercentage: '40',
	riskProfile: 'aggressive',
	monthlyContribution: '150.5',
	status: 'active'
};

async function create(fields: Record<string, string>) {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.append(key, value);
	const request = new Request('http://x/goals/new?/create', { method: 'POST', body });
	const result = await outcome(() =>
		actions.create({ request, locals: { session } } as unknown as Parameters<
			typeof actions.create
		>[0])
	);
	return isActionFailure(result)
		? { status: result.status, ...(result.data as unknown as object) }
		: result;
}
const notice = (text: string) => ({
	status: 303,
	location: '/goals?' + new URLSearchParams({ notice: text }).toString()
});

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z'), toFake: ['Date'] });
	vi.resetAllMocks();
	session.mayBeSuperseded = false;
	answer();
});
afterEach(() => void vi.useRealTimers());

describe('load', () => {
	test('what a new goal needs', async () => {
		const data = await loadPage();
		expect(data).toMatchObject({
			kind: 'goal',
			currency: 'EUR',
			portfolios: [{ id: PORTFOLIO, name: 'Growth' }],
			parkedLimit: null,
			emergencyPrice: 8238,
			today: '2026-12-31'
		});
		expect((data.currencies as { value: string }[]).slice(0, 3).map((o) => o.value)).toEqual([
			'EUR',
			'USD',
			'GBP'
		]);
		expect(calls().toSorted()).toEqual([OVERVIEW, PLAN, LISTS].toSorted());
	});

	test.each([
		['?kind=debt', 'debt'],
		['?kind=emergency', 'emergency'],
		['?kind=other', 'goal'],
		['?kind=', 'goal']
	])('%s', async (query, kind) => {
		expect(await loadPage(query)).toMatchObject({ kind });
	});

	test.each([
		[2746, 8238],
		[1000.4, 3001],
		[0, null],
		[null, null]
	])('an emergency fund is three months of spending: %s', async (monthlySpending, price) => {
		const plan = structuredClone(short);
		Object.assign(plan.realNumber, { monthlySpending });
		answer({ [PLAN]: plan });
		expect(await loadPage('?kind=emergency')).toMatchObject({ emergencyPrice: price });
	});

	test.each([
		['no goal yet', free(0), null],
		['room for one more', free(1), null],
		['no room', free(2), 2],
		['more than the limit', free(5), 2],
		['another limit', free(5, 5), 5],
		['Pro', { items: [], activeGoalCount: 9, isPro: true }, null],
		['Pro with a number', { ...free(9), isPro: true }, null],
		['not known', new FakeAPIError(503), null]
	])('the limit: %s', async (_name, overview, parkedLimit) => {
		answer({ [OVERVIEW]: overview });
		expect(await loadPage()).toMatchObject({ parkedLimit });
	});

	test('without the plan the currency is not known', async () => {
		answer({ [PLAN]: new FakeAPIError(503) });
		const data = await loadPage('?kind=emergency');
		expect(data).toMatchObject({ currency: null, emergencyPrice: null });
		// The ones a plan can count.
		expect(
			(data.currencies as { value: string }[])
				.map(({ value }) => value)
				.toSorted((a, b) => a.localeCompare(b))
				.join(' ')
		).toBe(
			'AUD BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR'
		);
	});

	test('portfolios that fail are not no portfolios', async () => {
		answer({ [LISTS]: new FakeAPIError(503) });
		expect(await loadPage()).toMatchObject({ portfolios: null });
		answer({ [LISTS]: [] });
		expect(await loadPage()).toMatchObject({ portfolios: [] });
	});

	test('a session the backend no longer accepts signs in again', async () => {
		answer({ [PLAN]: new FakeAPIError(401) });
		expect(await loadPage('?kind=debt')).toEqual({
			status: 303,
			location: '/login?next=%2Fgoals%2Fnew%3Fkind%3Ddebt'
		});
		expect(session.destroy).toHaveBeenCalledOnce();
	});
});

describe('create sends', () => {
	const constant = { annualContributionGrowth: 0, inflationAssumption: 0, riskProfile: 'moderate' };

	test('savings', async () => {
		expect(await create(goal)).toEqual(notice('The goal is saved.'));
		expect(calls()).toEqual([CREATE]);
		expect(created()).toEqual([
			{
				...constant,
				kind: 'savings',
				name: 'Summer in Japan',
				goalType: 'custom',
				targetAmount: 5000,
				targetDate: '2027-12-31',
				baseCurrency: 'EUR',
				startingCapital: 0,
				monthlyContribution: 0,
				expectedAnnualReturn: 0,
				status: 'active',
				portfolioAllocations: [],
				expenseCategoryLinks: []
			}
		]);
	});

	test('an emergency fund with cents and a rate', async () => {
		await create({
			...goal,
			goalType: 'emergency_fund',
			targetAmount: '8238.75',
			startingCapital: '120.5',
			interest: '2.5'
		});
		expect(created()).toMatchObject([
			{
				kind: 'savings',
				goalType: 'emergency_fund',
				targetAmount: 8238.75,
				startingCapital: 120.5,
				expectedAnnualReturn: 0.025
			}
		]);
	});

	test('an empty rate as 0', async () => {
		await create({ ...goal, interest: '' });
		expect(created()).toMatchObject([{ expectedAnnualReturn: 0 }]);
	});

	test('invested money', async () => {
		vi.spyOn(crypto, 'randomUUID').mockReturnValue('55555555-5555-4555-8555-555555555555');
		expect(await create(invested)).toEqual(notice('The goal is saved.'));
		expect(created()).toEqual([
			{
				kind: 'invest',
				name: 'New kitchen',
				goalType: 'custom',
				targetAmount: 20000,
				targetDate: '2035-06-30',
				baseCurrency: 'USD',
				startingCapital: 1500,
				monthlyContribution: 150.5,
				annualContributionGrowth: 0,
				inflationAssumption: 0.02,
				riskProfile: 'aggressive',
				status: 'active',
				portfolioAllocations: [
					{
						id: '55555555-5555-4555-8555-555555555555',
						portfolioListId: PORTFOLIO,
						allocationPercentage: 40
					}
				],
				expenseCategoryLinks: []
			}
		]);
	});

	test('a debt', async () => {
		expect(await create(debt)).toEqual(notice('The goal is saved.'));
		expect(created()).toEqual([
			{
				...constant,
				kind: 'debt',
				name: 'Credit card',
				goalType: 'custom',
				targetAmount: 2400.55,
				targetDate: '2027-12-31',
				baseCurrency: 'EUR',
				startingCapital: 0,
				monthlyContribution: 0,
				status: 'active',
				debtAnnualRate: 0.18,
				debtMinimumPayment: 60,
				portfolioAllocations: [],
				expenseCategoryLinks: []
			}
		]);
	});

	test('a debt without interest or a smallest payment, when that is what it says', async () => {
		await create({ ...debt, interest: '0', debtMinimumPayment: '0' });
		expect(created()).toMatchObject([{ debtAnnualRate: 0, debtMinimumPayment: 0 }]);
	});
});

describe('create sends nothing and says what is missing', () => {
	test.each([
		['a name', goal, { name: '  ' }, 'Enter a name.'],
		['a price', goal, { targetAmount: '' }, 'Enter what it will cost.'],
		['a price above 0', goal, { targetAmount: '0' }, 'Enter what it will cost.'],
		['what is saved', goal, { startingCapital: '' }, 'Enter an amount, or 0.'],
		['a currency', goal, { baseCurrency: '' }, 'Choose a currency.'],
		['a date', goal, { targetDate: '' }, 'Choose a date.'],
		['a real date', goal, { targetDate: '2027-02-30' }, 'Choose a date.'],
		['a likely rate', goal, { interest: '10.5' }, 'A savings rate must be between 0% and 10%'],
		['a portfolio', invested, { portfolioId: '' }, 'Choose a portfolio.'],
		[
			'a portfolio first, when there is none to choose',
			invested,
			{ portfolioId: '', startingCapital: '', monthlyContribution: '' },
			'Choose a portfolio.'
		],
		[
			'a share',
			invested,
			{ allocationPercentage: '0' },
			'Enter a share of the portfolio, up to 100%.'
		],
		[
			'a monthly amount',
			invested,
			{ monthlyContribution: '' },
			'Enter what you put in each month, or 0.'
		],
		['a balance', debt, { targetAmount: '' }, 'Enter what you still owe.'],
		['the interest', debt, { interest: '' }, 'Enter the interest for a year, from 0% to 100%.'],
		[
			'possible interest',
			debt,
			{ interest: '101' },
			'Enter the interest for a year, from 0% to 100%.'
		],
		[
			'the smallest payment',
			debt,
			{ debtMinimumPayment: '' },
			'Enter the smallest payment allowed, or 0.'
		]
	])('%s', async (_name, fields, change, problem) => {
		expect(await create({ ...fields, ...change })).toEqual({ status: 400, problem });
		expect(apiJSON).not.toHaveBeenCalled();
	});
});

describe('the free limit', () => {
	test('a goal is saved as parked, and it says why', async () => {
		answer({ [OVERVIEW]: free(5, 5) });
		const result = await create({ ...goal, status: 'paused' });
		expect(created()).toMatchObject([{ status: 'paused' }]);
		const text = 'Free includes 5 active goals. This one is saved as parked.';
		expect(result).toEqual(notice(text));
		expect(translateLabel('pt-PT', text)).toMatch(/^O plano gratuito inclui 5 /);
	});

	test.each([
		['the limit is not known', new FakeAPIError(503)],
		['there is room again', free(1)]
	])('says only that it is parked when %s', async (_name, overview) => {
		answer({ [OVERVIEW]: overview });
		expect(await create({ ...goal, status: 'paused' })).toEqual(
			notice('The goal is saved as parked.')
		);
	});

	test('an active goal that has no room is refused, and can be parked', async () => {
		answer({ [CREATE]: new FakeAPIError(403, 'Upgrade required.', 'upgrade_required') });
		expect(await create(goal)).toEqual({
			status: 403,
			problem: 'Free has no room for another active goal. You can save this one as parked.'
		});
	});

	test('with the limit of the server when it names one', async () => {
		answer({
			[CREATE]: new FakeAPIError(403, 'Upgrade required.', 'upgrade_required', { limit: 5 })
		});
		expect(await create(goal)).toEqual({
			status: 403,
			problem: 'Free includes 5 active goals. You can save this one as parked.'
		});
	});

	test.each([0, -1, 2.5, '5', null])('and without a number when that is %s', async (limit) => {
		answer({
			[CREATE]: new FakeAPIError(403, 'Upgrade required.', 'upgrade_required', { limit })
		});
		expect(await create(goal)).toEqual({
			status: 403,
			problem: 'Free has no room for another active goal. You can save this one as parked.'
		});
	});
});

describe('after an answer', () => {
	test('the guided start hears of a saved goal', async () => {
		session.get.mockReturnValue('set_goal');
		await create(goal);
		expect(session.set.mock.calls).toEqual([['guidedStartStepActed', true]]);
	});

	test.each([
		['a refusal', new FakeAPIError(400, 'Target date must be in the future')],
		['no answer', new TypeError('fetch failed')]
	])('and not of %s', async (_name, failure) => {
		session.get.mockReturnValue('set_goal');
		answer({ [CREATE]: failure });
		await create(goal);
		expect(created()).toHaveLength(1);
		expect(session.set).not.toHaveBeenCalled();
	});

	test.each([
		[400, 'Target date must be in the future'],
		[422, 'This currency is not supported'],
		[404, 'Portfolio not found'],
		[422, 'Active goal allocations for a portfolio cannot exceed 100%'],
		[422, "A debt's rate, minimum payment or balance is out of range"]
	])('passes on %s %s', async (status, reason) => {
		answer({ [CREATE]: new FakeAPIError(status, reason) });
		expect(await create(goal)).toEqual({ status, problem: reason });
	});

	test('a refusal nobody can read', async () => {
		answer({ [CREATE]: new FakeAPIError(400, "Value was not of type 'Double'") });
		expect(await create(goal)).toEqual({
			status: 400,
			problem: 'Could not save the goal. Try again.'
		});
	});

	test('another refusal of the plan is not about the limit', async () => {
		answer({ [CREATE]: new FakeAPIError(403, 'Missing scope') });
		expect(await create(goal)).toEqual({
			status: 403,
			problem: 'Could not save the goal. Try again.'
		});
	});

	test('an expired session', async () => {
		answer({ [CREATE]: new FakeAPIError(401) });
		expect(await create(goal)).toEqual({
			status: 401,
			problem: 'Your session expired. Sign in and try again.'
		});
	});

	test.each([
		['no answer', new TypeError('fetch failed')],
		['a failure', new FakeAPIError(500)],
		['a busy server', new FakeAPIError(503)]
	])('%s: the goal may be there', async (_name, failure) => {
		answer({ [CREATE]: failure });
		expect(await create(goal)).toEqual({
			status: 502,
			problem: 'Could not check that the goal is saved. Look at your goals before you try again.'
		});
	});
});
