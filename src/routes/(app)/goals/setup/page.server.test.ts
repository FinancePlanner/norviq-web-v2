import { isActionFailure, isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason = ''
	) {
		super(reason);
	}
}
const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	isAPIError: (e: unknown) => e instanceof FakeAPIError
}));

vi.mock('#lib/features/auth-onboarding/guided-start/guided.server.js', () => ({
	noteGuidedAction: vi.fn<() => Promise<void>>(async () => {})
}));

const { load, actions } = await import('./+page.server.js');

const PLAN = '/v1/financial-goals/plan';
const GOALS = '/v1/financial-goals';
const OVERVIEW = '/v1/financial-goals/overview';
const LISTS = '/v1/portfolio/lists';
const ID = '11111111-1111-4111-8111-111111111111';
const PORTFOLIO = '44444444-4444-4444-8444-444444444444';
const invested = {
	id: ID.toUpperCase(),
	name: 'New kitchen',
	portfolioListId: PORTFOLIO,
	goalType: 'home_purchase',
	targetAmount: 20000,
	targetDate: '2029-12-31',
	baseCurrency: 'EUR',
	startingCapital: 1500,
	monthlyContribution: 150,
	annualContributionGrowth: 0.02,
	inflationAssumption: 0.02,
	riskProfile: 'aggressive',
	expectedAnnualReturn: 0.08,
	status: 'paused',
	kind: 'invest',
	portfolioAllocations: [{ id: 'a', portfolioListId: PORTFOLIO, allocationPercentage: 60 }],
	expenseCategoryLinks: []
};
const overview = { items: [], activeGoalCount: 1, activeGoalLimit: 2, isPro: false };

/** Answers by path, or by "METHOD path"; an Error is thrown. */
function answer(answers: Record<string, unknown> = {}) {
	const all: Record<string, unknown> = {
		[PLAN]: structuredClone(short),
		[GOALS]: [invested],
		[OVERVIEW]: overview,
		[LISTS]: [{ id: PORTFOLIO.toUpperCase(), name: 'Growth' }],
		...answers
	};
	apiJSON.mockImplementation((_event, method, path) => {
		const value = all[`${String(method)} ${String(path)}`] ?? all[String(path)];
		return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
	});
}

const session = { mayBeSuperseded: false, destroy: vi.fn<() => void>() };
const open = (query = '') =>
	load({
		url: new URL('http://x/goals/setup' + query),
		locals: { session, locale: 'en' }
	} as unknown as Parameters<typeof load>[0]) as Promise<
		Record<string, unknown> & { currencies: { value: string }[] }
	>;

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z'), toFake: ['Date'] });
	apiJSON.mockReset();
	session.destroy.mockReset();
	answer();
});
afterEach(() => void vi.useRealTimers());

test('loads the plan with its currency first, and what a new goal needs', async () => {
	answer({ [PLAN]: { ...short, currency: 'CHF' } });
	const data = await open();
	expect(data).toMatchObject({
		plan: { currency: 'CHF' },
		goals: [{ name: 'New kitchen' }],
		portfolios: [{ id: PORTFOLIO, name: 'Growth' }],
		activeGoalLimit: 2,
		parkedLimit: null,
		today: '2026-12-31'
	});
	expect(data.currencies[0].value).toBe('CHF');
	expect(apiJSON.mock.calls.map((call) => String(call[2])).toSorted()).toEqual([
		GOALS,
		OVERVIEW,
		PLAN,
		LISTS
	]);
});

test('offers only what the server takes, and what the plan has', async () => {
	const values = async (currency: string) => {
		answer({ [PLAN]: { ...short, currency } });
		return (await open()).currencies.map(({ value }) => value);
	};
	const taken = await values('EUR');
	expect(taken.slice(0, 4)).toEqual(['EUR', 'USD', 'GBP', 'BRL']);
	expect(taken.toSorted().join(' ')).toBe(
		'AUD BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR'
	);
	expect(await values('TWD')).toEqual(['TWD', ...taken]);
});

test('what does not load is null, and there are still currencies', async () => {
	const down = new FakeAPIError(503);
	answer({ [PLAN]: down, [GOALS]: down, [OVERVIEW]: down, [LISTS]: down });
	const data = await open();
	expect(data).toMatchObject({
		plan: null,
		goals: null,
		portfolios: null,
		activeGoalLimit: null,
		parkedLimit: null
	});
	expect(data.currencies).toHaveLength(30);
});

test('no goals are not goals that did not load', async () => {
	answer({ [GOALS]: null });
	expect(await open()).toMatchObject({ goals: [] });
});

test.each([
	['full', { ...overview, activeGoalCount: 2 }, 2, 2],
	['one of one', { ...overview, activeGoalLimit: 1 }, 1, 1],
	['five', { ...overview, activeGoalLimit: 5 }, 5, null],
	['Pro', { ...overview, activeGoalLimit: null, isPro: true }, null, null],
	['Pro with a number', { ...overview, activeGoalCount: 9, isPro: true }, null, null]
])('the limit: %s', async (_name, limits, activeGoalLimit, parkedLimit) => {
	answer({ [OVERVIEW]: limits });
	expect(await open()).toMatchObject({ activeGoalLimit, parkedLimit });
});

test('a session that is over comes back to the same step', async () => {
	answer({ [PLAN]: new FakeAPIError(401) });
	const thrown: unknown = await open('?step=2').catch((err: unknown) => err);
	expect(isRedirect(thrown) && thrown.location).toBe('/login?next=%2Fgoals%2Fsetup%3Fstep%3D2');
	expect(session.destroy).toHaveBeenCalled();
});

test('the page can do this and nothing else', () => {
	expect(Object.keys(actions).toSorted()).toEqual([
		'create',
		'deleteCost',
		'numbers',
		'saveCost',
		'status',
		'toSavings'
	]);
});

async function send(action: 'create' | 'toSavings', fields: Record<string, string>) {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.append(key, value);
	const request = new Request('http://x/goals/setup', { method: 'POST', body });
	const result: unknown = await actions[action]({ request, locals: { session } } as never);
	return isActionFailure(result)
		? { status: result.status, ...(result.data as unknown as object) }
		: result;
}
const sent = (method: string) =>
	apiJSON.mock.calls.filter((call) => call[1] === method).map((call) => [call[2], call[3]]);

test('a new goal comes back with its id, for its figures in the plan', async () => {
	answer({ [`POST ${GOALS}`]: { id: 'NEW' } });
	const goal = {
		kind: 'savings',
		name: 'Summer in Japan',
		targetAmount: '5000',
		startingCapital: '0',
		baseCurrency: 'EUR',
		targetDate: '2027-12-31',
		status: 'active'
	};
	const saved = { id: 'NEW', name: 'Summer in Japan' };
	expect(await send('create', goal)).toEqual({ done: 'The goal is saved.', ...saved });
	expect(await send('create', { ...goal, status: 'paused' })).toEqual({
		done: 'The goal is saved as parked.',
		...saved
	});
});

describe('an invested goal from before, moved to savings', () => {
	const form = { goalId: ID, startedAs: 'invest', startedIn: 'EUR', startingCapital: '900.5' };
	const PUT = `PUT ${GOALS}/${ID}`;
	const at = (goal: object) => answer({ [`${GOALS}/${ID}`]: goal });

	test('keeps the rest as it is stored, like on the page of the goal', async () => {
		at(invested);
		expect(await send('toSavings', form)).toEqual({ done: 'The goal is saved.' });
		expect(sent('PUT')).toEqual([
			[
				`${GOALS}/${ID}`,
				{
					name: 'New kitchen',
					goalType: 'home_purchase',
					targetAmount: 20000,
					targetDate: '2029-12-31',
					baseCurrency: 'EUR',
					startingCapital: 900.5,
					monthlyContribution: 0,
					annualContributionGrowth: 0,
					inflationAssumption: 0,
					riskProfile: 'aggressive',
					expectedAnnualReturn: 0,
					status: 'paused',
					kind: 'savings',
					portfolioAllocations: [],
					expenseCategoryLinks: []
				}
			]
		]);
	});

	test('takes a new date', async () => {
		at({ ...invested, targetDate: '2026-01-31' });
		await send('toSavings', { ...form, targetDate: '2027-12-31' });
		expect(sent('PUT')).toMatchObject([[`${GOALS}/${ID}`, { targetDate: '2027-12-31' }]]);
	});

	test.each([
		['an amount', { startingCapital: '' }, 'Enter an amount, or 0.'],
		['an amount from 0', { startingCapital: '-1' }, 'Enter an amount, or 0.'],
		['a date', { targetDate: '' }, 'Choose a date.'],
		['a goal', { goalId: 'x' }, 'Choose a goal.']
	])('needs %s', async (_name, change, problem) => {
		at(invested);
		expect(await send('toSavings', { ...form, ...change })).toEqual({ status: 400, problem });
		expect(sent('PUT')).toEqual([]);
	});

	test.each([
		['a debt', { kind: 'debt' }],
		['savings, with another amount,', { kind: 'savings' }],
		['in another currency', { baseCurrency: 'USD' }]
	])('is refused when it is %s now', async (_name, change) => {
		at({ ...invested, ...change });
		expect(await send('toSavings', form)).toEqual({
			status: 409,
			problem: 'This goal changed in the meantime. Here is what it is now.',
			reload: true
		});
		expect(sent('PUT')).toEqual([]);
	});

	test('a lost answer: saving again is safe', async () => {
		answer({ [`${GOALS}/${ID}`]: invested, [PUT]: new Error('gone') });
		expect(await send('toSavings', form)).toEqual({
			status: 502,
			problem: 'Could not check that the goal is saved. It is safe to save it again.',
			reload: true
		});
		at({ ...invested, kind: 'savings', startingCapital: 900.5 });
		expect(await send('toSavings', form)).toEqual({ done: 'The goal is saved.' });
	});

	test('the amount can be corrected, and the interest of the savings stays', async () => {
		at({ ...invested, kind: 'savings', expectedAnnualReturn: 0.02 });
		const correct = { ...form, startedAs: 'savings' };
		expect(await send('toSavings', correct)).toEqual({ done: 'The goal is saved.' });
		expect(sent('PUT')).toMatchObject([
			[`${GOALS}/${ID}`, { kind: 'savings', startingCapital: 900.5, expectedAnnualReturn: 0.02 }]
		]);
		at(invested);
		expect(await send('toSavings', correct)).toMatchObject({ status: 409 });
	});

	test('one that was removed elsewhere is not there any more', async () => {
		answer({ [`${GOALS}/${ID}`]: new FakeAPIError(404, 'Financial goal not found') });
		expect(await send('toSavings', form)).toEqual({
			status: 404,
			problem: 'This goal was removed.',
			reload: true
		});
	});

	test('a date that passed is for the server to refuse', async () => {
		const problem = 'Target date must be in the future';
		answer({ [`${GOALS}/${ID}`]: invested, [PUT]: new FakeAPIError(400, problem) });
		expect(await send('toSavings', form)).toEqual({ status: 400, problem });
	});
});
