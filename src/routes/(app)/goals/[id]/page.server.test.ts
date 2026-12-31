import { isActionFailure, isHttpError, isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import debts from '#lib/features/dashboard/goals/__fixtures__/debt.json';
import leftOut from '#lib/features/dashboard/goals/__fixtures__/left-out.json';
import notSetUp from '#lib/features/dashboard/goals/__fixtures__/not-set-up-with-goals.json';
import numbers from '#lib/features/dashboard/goals/__fixtures__/numbers.json';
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

const PORTFOLIO = '44444444-4444-4444-8444-444444444444';
const OTHER = '55555555-5555-4555-8555-555555555555';
/** The plan writes its ids in upper case, an address can have them either way. */
const ID = short.goals[0].id.toLowerCase();
const PLAN = 'GET /v1/financial-goals/plan';
const LISTS = 'GET /v1/portfolio/lists';
const goalKeys = (id: string) => ({
	get: `GET /v1/financial-goals/${id}`,
	put: `PUT /v1/financial-goals/${id}`,
	progress: `GET /v1/financial-goals/${id}/progress`,
	suggestions: `GET /v1/financial-goals/${id}/suggestions`,
	logged: `GET /v1/financial-goals/${id}/contributions`,
	log: `POST /v1/financial-goals/${id}/contributions`,
	whatIf: `POST /v1/financial-goals/${id}/what-if`
});
const GOAL = goalKeys(ID);

const savings = {
	id: ID.toUpperCase(),
	name: 'Summer in Japan',
	portfolioListId: PORTFOLIO,
	goalType: 'emergency_fund',
	targetAmount: 5000,
	targetDate: '2027-12-01',
	baseCurrency: 'EUR',
	startingCapital: 250,
	monthlyContribution: 75,
	annualContributionGrowth: 0,
	inflationAssumption: 0,
	riskProfile: 'moderate',
	expectedAnnualReturn: 0.02,
	status: 'active',
	kind: 'savings',
	portfolioAllocations: [],
	expenseCategoryLinks: [{ id: OTHER, categoryId: OTHER, role: 'reduction_candidate' }],
	createdAt: '2026-01-01T00:00:00Z',
	updatedAt: '2026-01-02T00:00:00Z'
};
const allocation = (portfolioListId: string, allocationPercentage: number) => ({
	id: portfolioListId,
	portfolioListId,
	allocationPercentage
});
const invested = {
	...savings,
	goalType: 'home_purchase',
	kind: 'invest',
	startingCapital: 1500,
	monthlyContribution: 150,
	annualContributionGrowth: 0.01,
	inflationAssumption: 0.03,
	riskProfile: 'aggressive',
	expectedAnnualReturn: 0.085,
	portfolioAllocations: [allocation(PORTFOLIO, 60), allocation(OTHER, 25.5)]
};
const debt = {
	...savings,
	name: 'Credit card',
	goalType: 'custom',
	kind: 'debt',
	targetAmount: 3000,
	startingCapital: 0,
	monthlyContribution: 0,
	expectedAnnualReturn: 0,
	debtAnnualRate: 0.18,
	debtMinimumPayment: 60,
	debtBalance: 2400.1234
};

/** Answers by "METHOD path"; an Error is thrown. */
function answer(answers: Record<string, unknown> = {}) {
	const all: Record<string, unknown> = {
		[PLAN]: structuredClone(short),
		[LISTS]: [{ id: PORTFOLIO.toUpperCase(), name: 'Growth', kind: 'personal' }],
		[GOAL.get]: savings,
		[GOAL.progress]: { goalId: ID },
		[GOAL.suggestions]: [{ id: OTHER }],
		[GOAL.logged]: [{ id: OTHER, amount: 5 }],
		...answers
	};
	apiJSON.mockImplementation((_event, method, path) => {
		const value = all[`${String(method)} ${String(path)}`];
		return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
	});
}
const calls = () => apiJSON.mock.calls.map((c) => `${String(c[1])} ${String(c[2])}`);
const bodies = (key: string) =>
	apiJSON.mock.calls.filter((c) => `${String(c[1])} ${String(c[2])}` === key).map((c) => c[3]);

const session = {
	mayBeSuperseded: false,
	destroy: vi.fn<() => void>(),
	signOutForRequest: vi.fn<() => void>()
};

/** Where it goes to, the page of an error, or what it returns. */
async function outcome(run: () => unknown): Promise<unknown> {
	try {
		return await run();
	} catch (thrown) {
		if (isRedirect(thrown)) return { status: thrown.status, location: thrown.location };
		if (isHttpError(thrown)) return { status: thrown.status, message: thrown.body.message };
		throw thrown;
	}
}
const loadPage = (id = ID, query = '', locale = 'en') =>
	outcome(() =>
		load({
			params: { id },
			url: new URL(`http://x/goals/${id}${query}`),
			locals: { session, locale }
		} as unknown as Parameters<typeof load>[0])
	) as Promise<Record<string, unknown>>;

type Name = keyof typeof actions;
async function act(name: Name, fields: Record<string, string> = {}, id = ID) {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.append(key, value);
	const request = new Request(`http://x/goals/${id}?/${name}`, { method: 'POST', body });
	const event = { request, params: { id }, locals: { session, locale: 'en' } };
	const result = await outcome(() => actions[name](event as never));
	return isActionFailure(result)
		? { status: result.status, ...(result.data as unknown as object) }
		: result;
}

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z'), toFake: ['Date'] });
	vi.resetAllMocks();
	session.mayBeSuperseded = false;
	answer();
});
afterEach(() => void vi.useRealTimers());

describe('load', () => {
	test('a goal with its plan, its projection and what was logged', async () => {
		const data = await loadPage();
		expect(data).toMatchObject({
			id: ID,
			goal: savings,
			plan: short,
			portfolios: [{ id: PORTFOLIO, name: 'Growth' }],
			progress: { goalId: ID },
			suggestions: [{ id: OTHER }],
			projects: true,
			logged: [{ id: OTHER, amount: 5 }],
			today: '2026-12-31',
			notice: ''
		});
		expect(calls().toSorted()).toEqual(
			[PLAN, LISTS, GOAL.get, GOAL.progress, GOAL.suggestions, GOAL.logged].toSorted()
		);
	});

	test('takes an id in upper case', async () => {
		expect(await loadPage(ID.toUpperCase())).toMatchObject({ id: ID, goal: savings });
		expect(calls()).toContain(GOAL.get);
	});

	test('passes on what an action said, and nothing else', async () => {
		const notice = 'Review draft created. No budget or portfolio changes were applied.';
		const query = new URLSearchParams({ notice }).toString();
		expect(await loadPage(ID, `?${query}`)).toMatchObject({ notice });
		expect(await loadPage(ID, '?notice=Hello')).toMatchObject({ notice: '' });
	});

	test("the goal's own currency is in the list, after that of the plan", async () => {
		answer({ [GOAL.get]: { ...savings, baseCurrency: 'XAF' } });
		const { currencies } = (await loadPage()) as { currencies: { value: string }[] };
		expect(currencies.slice(0, 3).map((one) => one.value)).toEqual(['EUR', 'XAF', 'USD']);
		// And else only what a plan can count.
		expect(currencies).toHaveLength(31);
	});

	test.each([
		['unknown, or of someone else', ID, new FakeAPIError(404, 'Financial goal not found')],
		['not an id', 'new-car', savings]
	])('404 for one that is %s', async (_name, id, found) => {
		answer({ [GOAL.get]: found });
		const page = { status: 404, message: 'This goal does not exist.' };
		expect(await loadPage(id)).toEqual(page);
		const portuguese = await loadPage(id, '', 'pt-PT');
		expect(portuguese).toMatchObject({ status: 404 });
		expect(portuguese.message).not.toBe(page.message);
	});

	test('a goal that does not load is not a goal that does not exist', async () => {
		answer({ [GOAL.get]: new FakeAPIError(503) });
		expect(await loadPage()).toMatchObject({
			goal: null,
			progress: null,
			projects: false,
			logged: null
		});
	});

	test.each([
		['the plan', { [PLAN]: new FakeAPIError(503) }, { plan: null, projects: false }],
		[
			'the progress',
			{ [GOAL.progress]: new FakeAPIError(503) },
			{ progress: null, suggestions: [{ id: OTHER }] }
		],
		[
			'the suggestions',
			{ [GOAL.suggestions]: new FakeAPIError(503) },
			{ progress: { goalId: ID }, suggestions: null }
		],
		['what was logged', { [GOAL.logged]: new FakeAPIError(503) }, { logged: null }],
		['the portfolios', { [LISTS]: new FakeAPIError(503) }, { portfolios: null }]
	])('without %s the goal is there', async (_name, failure, data) => {
		answer(failure);
		expect(await loadPage()).toMatchObject({ goal: savings, ...data });
	});

	test.each([
		['the money is not known', numbers],
		['the numbers were not checked', notSetUp],
		['the plan leaves the goal out', leftOut]
	])('savings have no projection while %s, but what is saved', async (_name, plan) => {
		const [goal] = plan.leftOut.length > 0 ? plan.leftOut : plan.goals;
		const keys = goalKeys(goal.id.toLowerCase());
		answer({
			[PLAN]: plan,
			[keys.get]: { ...savings, id: goal.id },
			[keys.logged]: [],
			[keys.progress]: { currentValue: 9 }
		});
		expect(await loadPage(goal.id)).toMatchObject({
			projects: false,
			progress: { currentValue: 9 },
			suggestions: null,
			logged: []
		});
		expect(calls()).not.toContain(keys.suggestions);
	});

	test('invested money has one of its own, whatever the plan knows', async () => {
		answer({ [PLAN]: numbers, [GOAL.get]: { ...invested, kind: undefined } });
		expect(await loadPage()).toMatchObject({ projects: true, progress: { goalId: ID } });
		answer({ [PLAN]: new FakeAPIError(503), [GOAL.get]: invested });
		expect(await loadPage()).toMatchObject({ projects: true, progress: { goalId: ID } });
	});

	test.each(['paused', 'completed', 'archived'])('a %s goal has only its form', async (status) => {
		answer({ [GOAL.get]: { ...invested, status } });
		expect(await loadPage()).toMatchObject({
			goal: { status },
			progress: null,
			projects: false,
			logged: null
		});
		expect(calls().toSorted()).toEqual([PLAN, LISTS, GOAL.get].toSorted());
	});

	test.each([PLAN, GOAL.get, GOAL.progress])(
		'a session the backend no longer accepts signs in again: %s',
		async (key) => {
			answer({ [key]: new FakeAPIError(401) });
			expect(await loadPage(ID, '?notice=Hi')).toEqual({
				status: 303,
				location: `/login?next=%2Fgoals%2F${ID}%3Fnotice%3DHi`
			});
			expect(session.destroy).toHaveBeenCalled();
		}
	);
});

test('the page can do this and nothing else', () => {
	expect(Object.keys(actions).toSorted()).toEqual(['accept', 'log', 'save', 'status', 'whatIf']);
});

const stored = {
	name: 'Summer in Japan',
	goalType: 'emergency_fund',
	targetAmount: 5000,
	targetDate: '2027-12-01',
	baseCurrency: 'EUR',
	startingCapital: 250,
	monthlyContribution: 75,
	annualContributionGrowth: 0,
	inflationAssumption: 0,
	riskProfile: 'moderate',
	expectedAnnualReturn: 0.02,
	status: 'active',
	kind: 'savings',
	portfolioAllocations: [],
	expenseCategoryLinks: savings.expenseCategoryLinks
};
const savingsForm = {
	kind: 'savings',
	startedAs: 'savings',
	startedIn: 'EUR',
	name: ' Japan ',
	targetAmount: '5500.5',
	startingCapital: '300',
	baseCurrency: 'USD',
	targetDate: '2028-06-30',
	interest: '2.5'
};
const investForm = {
	kind: 'invest',
	startedAs: 'invest',
	startedIn: 'EUR',
	name: 'Japan',
	targetAmount: '6000',
	startingCapital: '1500',
	baseCurrency: 'EUR',
	targetDate: '2035-06-30',
	portfolioId: '',
	riskProfile: 'aggressive',
	monthlyContribution: '150'
};
const debtForm = {
	kind: 'debt',
	startedAs: 'debt',
	startedIn: 'EUR',
	name: 'Card',
	baseCurrency: 'EUR',
	targetDate: '2028-01-31',
	interest: '14.5',
	debtMinimumPayment: '70'
};
const save = async (goal: object, fields: Record<string, string>) => {
	answer({ [GOAL.get]: goal });
	const result = await act('save', fields);
	return { result, body: bodies(GOAL.put)[0] as Record<string, unknown> };
};
const done = { done: 'The goal is saved.' };
const CHANGED = 'This goal changed in the meantime. Here is what it is now.';

describe('save sends', () => {
	test('savings: what the form shows on top of what is stored now', async () => {
		const { result, body } = await save({ ...savings, status: 'paused' }, savingsForm);
		expect(result).toEqual(done);
		expect(calls()).toEqual([GOAL.get, GOAL.put]);
		expect(body).toEqual({
			...stored,
			name: 'Japan',
			targetAmount: 5500.5,
			startingCapital: 300,
			baseCurrency: 'USD',
			targetDate: '2028-06-30',
			expectedAnnualReturn: 0.025,
			status: 'paused'
		});
	});

	test('invested money: every portfolio and the return stay', async () => {
		const { result, body } = await save(invested, investForm);
		expect(result).toEqual(done);
		expect(body).toEqual({
			...stored,
			kind: 'invest',
			goalType: 'home_purchase',
			name: 'Japan',
			targetAmount: 6000,
			targetDate: '2035-06-30',
			startingCapital: 1500,
			monthlyContribution: 150,
			annualContributionGrowth: 0.01,
			inflationAssumption: 0.03,
			riskProfile: 'aggressive',
			expectedAnnualReturn: 0.085,
			portfolioAllocations: invested.portfolioAllocations
		});
	});

	test('another portfolio in the place of those', async () => {
		const { body } = await save(invested, {
			...investForm,
			portfolioId: PORTFOLIO,
			allocationPercentage: '40'
		});
		expect(body.portfolioAllocations).toMatchObject([
			{ portfolioListId: PORTFOLIO, allocationPercentage: 40 }
		]);
	});

	test.each([
		['conservative', undefined],
		['moderate', undefined],
		['aggressive', 0.085]
	])('a %s profile with a return that fits it', async (riskProfile, expected) => {
		const { body } = await save(invested, { ...investForm, riskProfile });
		expect(body).toMatchObject({ riskProfile });
		// Without one the server takes that of the profile.
		expect(body.expectedAnnualReturn).toBe(expected);
	});

	test('a return that fits the new profile too stays', async () => {
		const goal = { ...invested, riskProfile: 'moderate', expectedAnnualReturn: 0.07 };
		const { body } = await save(goal, investForm);
		expect(body).toMatchObject({ riskProfile: 'aggressive', expectedAnnualReturn: 0.07 });
	});

	test('the return of an unchanged profile, whatever it is', async () => {
		const { body } = await save({ ...invested, expectedAnnualReturn: 0.02 }, investForm);
		expect(body).toMatchObject({ expectedAnnualReturn: 0.02 });
	});

	test.each([
		['', 0],
		['1.5', 0.015]
	])('invested money that becomes savings, with a rate of "%s"', async (interest, rate) => {
		const { result, body } = await save(invested, {
			...savingsForm,
			startedAs: 'invest',
			startingCapital: '900',
			interest
		});
		expect(result).toEqual(done);
		expect(body).toMatchObject({
			kind: 'savings',
			startingCapital: 900,
			expectedAnnualReturn: rate,
			monthlyContribution: 0,
			annualContributionGrowth: 0,
			inflationAssumption: 0,
			portfolioAllocations: []
		});
	});

	test('savings that become invested, as a new invested goal', async () => {
		const { body } = await save(savings, {
			...investForm,
			startedAs: 'savings',
			riskProfile: 'moderate',
			portfolioId: PORTFOLIO,
			allocationPercentage: '100'
		});
		expect(body).toMatchObject({
			kind: 'invest',
			monthlyContribution: 150,
			annualContributionGrowth: 0,
			inflationAssumption: 0.02,
			portfolioAllocations: [{ portfolioListId: PORTFOLIO, allocationPercentage: 100 }]
		});
		expect(body, 'a savings rate is no return').not.toHaveProperty('expectedAnnualReturn');
	});

	test('a debt without its balance when that was not changed', async () => {
		const { result, body } = await save(debt, debtForm);
		expect(result).toEqual(done);
		expect(body).toEqual({
			...stored,
			kind: 'debt',
			goalType: 'custom',
			name: 'Card',
			// What the debt started at, and not what is left of it.
			targetAmount: 3000,
			targetDate: '2028-01-31',
			startingCapital: 0,
			monthlyContribution: 0,
			expectedAnnualReturn: 0,
			debtAnnualRate: 0.145,
			debtMinimumPayment: 70
		});
	});

	test.each([
		['2100.5', 2100.5],
		['0', 0]
	])('a balance that was corrected to %s', async (debtBalance, sent) => {
		const { body } = await save(debt, { ...debtForm, debtBalance });
		expect(body).toMatchObject({ debtBalance: sent, targetAmount: 3000 });
	});
});

describe('save sends nothing and says what is missing', () => {
	test.each([
		['a name', savings, savingsForm, { name: ' ' }, 'Enter a name.'],
		['a price', savings, savingsForm, { targetAmount: '0' }, 'Enter what it will cost.'],
		['a date', savings, savingsForm, { targetDate: '' }, 'Choose a date.'],
		[
			'what is saved today',
			invested,
			savingsForm,
			{ startingCapital: '', startedAs: 'invest' },
			'Enter an amount, or 0.'
		],
		[
			'a portfolio for savings',
			savings,
			investForm,
			{ startedAs: 'savings' },
			'Choose a portfolio.'
		],
		[
			'a share',
			invested,
			investForm,
			{ portfolioId: PORTFOLIO, allocationPercentage: '' },
			'Enter a share of the portfolio, up to 100%.'
		],
		['a balance', debt, debtForm, { debtBalance: '' }, 'Enter what you still owe.']
	])('%s', async (_name, goal, fields, change, problem) => {
		const { result } = await save(goal, { ...fields, ...change });
		expect(result).toEqual({ status: 400, problem });
		expect(bodies(GOAL.put)).toEqual([]);
	});
});

describe('a goal that became another kind in the meantime', () => {
	test.each([
		['savings', debt, savingsForm],
		['invested', savings, investForm],
		['without a kind to start from', invested, { ...savingsForm, startedAs: '' }]
	])('is not turned back: %s', async (_name, goal, fields) => {
		const { result, body } = await save(goal, fields);
		expect(result).toEqual({ status: 409, problem: CHANGED, reload: true });
		expect(body).toBeUndefined();
	});

	test('by this form: the answer was lost, and saving again is safe', async () => {
		const { result } = await save(invested, { ...investForm, startedAs: 'savings' });
		expect(result).toEqual(done);
	});
});

describe('a goal that has another currency in the meantime', () => {
	const dollars = { ...savings, baseCurrency: 'USD' };

	test.each([
		['the form started with', dollars, { baseCurrency: 'EUR' }],
		['nor the chosen one', { ...savings, baseCurrency: 'GBP' }, {}],
		['a form that does not say it', dollars, { baseCurrency: 'EUR', startedIn: '' }]
	])('is not written back when it is not what %s', async (_name, goal, change) => {
		const { result, body } = await save(goal, { ...savingsForm, ...change });
		expect(result).toEqual({ status: 409, problem: CHANGED, reload: true });
		expect(body).toBeUndefined();
	});

	test('by this form: the answer was lost, and saving again is safe', async () => {
		const { result, body } = await save(dollars, savingsForm);
		expect(result).toEqual(done);
		expect(body.baseCurrency).toBe('USD');
	});
});

test('an invested goal without rows is all of its portfolio', async () => {
	const { result, body } = await save({ ...invested, portfolioAllocations: [] }, investForm);
	expect(result).toEqual(done);
	expect(body.portfolioAllocations).toMatchObject([
		{ portfolioListId: PORTFOLIO, allocationPercentage: 100 }
	]);
	const none = { ...invested, portfolioAllocations: null, portfolioListId: null };
	expect((await save(none, investForm)).result).toMatchObject({ problem: 'Choose a portfolio.' });
});

describe('after saving', () => {
	test.each([
		[400, 'Target date must be in the future'],
		[
			422,
			"This goal already has history in EUR, so its currency can't change. Create a new goal for another currency."
		],
		[422, 'Active goal allocations for a portfolio cannot exceed 100%'],
		[422, 'Expected return must remain within one percentage point of the selected risk profile'],
		[404, 'Financial goal not found']
	])('passes on %s %s', async (status, reason) => {
		answer({ [GOAL.put]: new FakeAPIError(status, reason) });
		expect(await act('save', savingsForm)).toEqual({ status, problem: reason });
	});

	test('a refusal nobody can read', async () => {
		answer({ [GOAL.put]: new FakeAPIError(400, "Value was not of type 'Double'") });
		expect(await act('save', savingsForm)).toEqual({
			status: 400,
			problem: 'Could not save the goal. Try again.'
		});
	});

	test.each([new TypeError('fetch failed'), new FakeAPIError(503)])(
		'no answer: it may be saved, and saving again is safe',
		async (failure) => {
			answer({ [GOAL.put]: failure });
			expect(await act('save', savingsForm)).toEqual({
				status: 502,
				problem: 'Could not check that the goal is saved. It is safe to save it again.',
				reload: true
			});
		}
	);

	test('a goal that could not be read first is not saved', async () => {
		answer({ [GOAL.get]: new FakeAPIError(503) });
		expect(await act('save', savingsForm)).toEqual({
			status: 502,
			problem: 'Could not save the goal. Try again.'
		});
		expect(calls()).toEqual([GOAL.get]);
	});
});

describe('log', () => {
	const fields = {
		currency: 'EUR',
		amount: '50.25',
		occurredAt: '2026-12-31',
		note: ' Sold the bike '
	};

	test('money, with a note', async () => {
		expect(await act('log', fields)).toEqual({ done: 'The money is logged.' });
		expect(calls()).toEqual([GOAL.get, GOAL.log]);
		expect(bodies(GOAL.log)).toEqual([
			{ amount: 50.25, occurredAt: '2026-12-31', note: 'Sold the bike' }
		]);
	});

	test('money without a note', async () => {
		await act('log', { ...fields, note: ' ' }, ID.toUpperCase());
		expect(bodies(GOAL.log)).toEqual([{ amount: 50.25, occurredAt: '2026-12-31' }]);
	});

	test.each([
		[{ amount: '' }, 'Enter an amount above 0.'],
		[{ amount: '0' }, 'Enter an amount above 0.'],
		[{ amount: '-5' }, 'Enter an amount above 0.'],
		[{ occurredAt: '' }, 'Choose a date.'],
		[{ occurredAt: '2026-02-30' }, 'Choose a date.']
	])('asks for what is missing: %o', async (change, problem) => {
		expect(await act('log', { ...fields, ...change })).toEqual({ status: 400, problem });
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test.each(['USD', ''])('money shown in another currency (%s) is not logged', async (currency) => {
		expect(await act('log', { ...fields, currency })).toEqual({
			status: 409,
			problem: CHANGED,
			reload: true
		});
		expect(bodies(GOAL.log)).toEqual([]);
	});

	test('money is not logged when the goal cannot be read first', async () => {
		answer({ [GOAL.get]: new FakeAPIError(503) });
		expect(await act('log', fields)).toEqual({
			status: 502,
			problem: 'Could not log the money. Try again.'
		});
		expect(bodies(GOAL.log)).toEqual([]);
	});

	test('a day that is still to come is for the server to refuse', async () => {
		const problem = 'Contribution must be positive and cannot be in the future';
		answer({ [GOAL.log]: new FakeAPIError(400, problem) });
		expect(await act('log', { ...fields, occurredAt: '2027-01-01' })).toEqual({
			status: 400,
			problem
		});
	});

	test.each([new TypeError('fetch failed'), new FakeAPIError(500)])(
		'no answer: it may be logged, and twice is wrong',
		async (failure) => {
			answer({ [GOAL.log]: failure });
			expect(await act('log', fields)).toEqual({
				status: 502,
				problem: 'Could not check that the money is logged. Look at the list before you try again.',
				reload: true
			});
		}
	);
});

describe('what-if', () => {
	const fields = { monthlyContribution: '200', expectedAnnualReturn: '7.5' };

	test('sends the return as a fraction', async () => {
		answer({ [GOAL.whatIf]: { scenario: 1 } });
		expect(await act('whatIf', fields)).toEqual({ whatIf: { scenario: 1 } });
		expect(bodies(GOAL.whatIf)).toEqual([
			{ monthlyContribution: 200, expectedAnnualReturn: 0.075 }
		]);
	});

	test.each([
		[{ monthlyContribution: '' }, 'Enter a valid monthly contribution'],
		[{ expectedAnnualReturn: 'x' }, 'Enter a valid annual return']
	])('asks for %o', async (change, problem) => {
		expect(await act('whatIf', { ...fields, ...change })).toEqual({ status: 400, problem });
	});

	test('a return that is too far from its own', async () => {
		answer({ [GOAL.whatIf]: new FakeAPIError(400, 'Invalid what-if assumptions') });
		expect(await act('whatIf', fields)).toEqual({
			status: 400,
			problem: 'Choose a return at most one point away from the one of this goal.'
		});
	});

	test('a failure', async () => {
		answer({ [GOAL.whatIf]: new FakeAPIError(503) });
		expect(await act('whatIf', fields)).toEqual({
			status: 502,
			problem: 'Could not calculate the scenario.'
		});
	});
});

describe('accept', () => {
	const ACCEPT = `POST /v1/financial-goals/${ID}/suggestions/${OTHER}/accept`;

	test('comes back to the goal', async () => {
		expect(await act('accept', { suggestionId: OTHER.toUpperCase() })).toEqual({
			status: 303,
			location: `/goals/${ID}?${new URLSearchParams({
				notice: 'Review draft created. No budget or portfolio changes were applied.'
			}).toString()}`
		});
		expect(calls()).toEqual([ACCEPT]);
	});

	test('of a part of Pro is not about the free limit', async () => {
		answer({
			[ACCEPT]: new FakeAPIError(403, 'Upgrade required. feature=goalPlanning', 'upgrade_required')
		});
		expect(await act('accept', { suggestionId: OTHER })).toEqual({
			status: 403,
			problem: 'This adjustment is part of Pro.'
		});
	});

	test.each([
		[409, 'Suggestion is no longer open'],
		[404, 'Suggestion not found']
	])('of one that is gone shows what there is now: %s', async (status, reason) => {
		answer({ [ACCEPT]: new FakeAPIError(status, reason) });
		expect(await act('accept', { suggestionId: OTHER })).toEqual({
			status: 409,
			problem: 'This adjustment is no longer open.',
			reload: true
		});
	});

	test.each([new TypeError('fetch failed'), new FakeAPIError(500)])(
		'without an answer it may be prepared',
		async (failure) => {
			answer({ [ACCEPT]: failure });
			expect(await act('accept', { suggestionId: OTHER })).toEqual({
				status: 502,
				problem:
					'Could not check that the draft is prepared. Try again only if the adjustment is still in the list.',
				reload: true
			});
		}
	);

	test('something that is no id', async () => {
		expect(await act('accept', { suggestionId: 'x' })).toEqual({
			status: 400,
			problem: 'Could not prepare the adjustment draft.'
		});
	});
});

test('parks the goal, and says the limit when it cannot be active again', async () => {
	const BULK = 'PATCH /v1/financial-goals/bulk';
	const goalId = ID.toUpperCase();
	expect(await act('status', { goalId, status: 'paused' })).toEqual({
		done: 'The goal is parked.'
	});
	expect(bodies(BULK)).toEqual([{ goalIds: [ID], status: 'paused' }]);
	answer({ [BULK]: new FakeAPIError(403, 'Upgrade required.', 'upgrade_required', { limit: 5 }) });
	expect(await act('status', { goalId, status: 'active' })).toEqual({
		status: 403,
		problem: 'Free includes 5 active goals. Park one, or see Pro.'
	});
});

test('a debt has a projection when the plan has it', async () => {
	const { id } = debts.goals[1];
	const keys = goalKeys(id.toLowerCase());
	answer({ [PLAN]: debts, [keys.get]: { ...debt, id }, [keys.progress]: { goalId: id } });
	expect(await loadPage(id)).toMatchObject({ projects: true, progress: { goalId: id } });
});
