import { beforeEach, describe, expect, test, vi } from 'vitest';
import catalogue from '#lib/i18n/pt-PT.json';
import sentences from '#lib/i18n/pt-PT-patterns.json';
import { translateLabel } from '#lib/i18n/index.js';
import short from './__fixtures__/short.json';
import close from './__fixtures__/close.json';
import { isDateRefusal } from './plan-state.js';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason: string,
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

const { SHOWN_REASONS, SHOWN_PATTERNS, readableReason } = await import('./form.server.js');
const { loadPlan, saveNumbers, saveSettings, planActions, planProblem, PLAN_TEXT } =
	await import('./plan.server.js');

const GOAL = '11111111-1111-4111-8111-111111111111';
const COST = '44444444-4444-4444-8444-444444444444';
const PLAN = '/v1/financial-goals/plan';
const SETTINGS = '/v1/financial-goals/plan/settings';

const goal = {
	id: GOAL,
	name: 'Card',
	goalType: 'custom',
	targetAmount: 2400,
	targetDate: '2099-12-01',
	baseCurrency: 'EUR',
	startingCapital: 0,
	monthlyContribution: 0,
	annualContributionGrowth: 0,
	inflationAssumption: 0.02,
	riskProfile: 'moderate',
	status: 'active',
	kind: 'debt',
	debtAnnualRate: 0.2,
	debtMinimumPayment: 60,
	debtBalance: 2400.1234,
	portfolioAllocations: [],
	expenseCategoryLinks: []
};
const savings = {
	...goal,
	kind: 'savings',
	debtAnnualRate: undefined,
	debtMinimumPayment: undefined,
	debtBalance: undefined
};
const invest = {
	...savings,
	kind: 'invest',
	expectedAnnualReturn: 0.06,
	portfolioAllocations: [{ id: COST, portfolioListId: COST, allocationPercentage: 100 }]
};
const GET_GOAL = `GET /v1/financial-goals/${GOAL}`;
const PUT_GOAL = `PUT /v1/financial-goals/${GOAL}`;
const passed = "This goal's date has passed. Choose a new date first.";
const expired = 'Your session expired. Sign in and try again.';
const decodeError = "Value was not of type 'Double' at path 'amount'. Expected to decode Double.";

type Answers = Record<string, unknown>;

/** Answers by "METHOD path"; an Error is thrown. */
function answer(answers: Answers = {}) {
	const all: Answers = {
		[`GET ${PLAN}`]: structuredClone(short),
		[`GET /v1/financial-goals/${GOAL}`]: goal,
		...answers
	};
	apiJSON.mockImplementation((_e, method, path) => {
		const value = all[`${String(method)} ${String(path)}`];
		return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
	});
}

const calls = () => apiJSON.mock.calls.map((c) => `${String(c[1])} ${String(c[2])}`);
const sent = (key: string) =>
	apiJSON.mock.calls.find((c) => `${String(c[1])} ${String(c[2])}` === key)?.[3] as Record<
		string,
		unknown
	>;

type Name = keyof typeof planActions;
async function act(name: Name, fields: Record<string, string>) {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.append(key, value);
	const request = new Request('http://x/goals', { method: 'POST', body });
	const event = { request } as unknown as Parameters<(typeof planActions)[Name]>[0];
	return (await planActions[name](event)) as {
		status?: number;
		data?: { problem: string; reload?: true };
		done?: string;
		[key: string]: unknown;
	};
}

const changed = 'Your plan changed. Here are the new figures.';
const upgrade = new FakeAPIError(
	403,
	'Upgrade required. feature=goals plan=free required=pro',
	'upgrade_required'
);

beforeEach(() => {
	apiJSON.mockReset();
});

describe('loadPlan and saveSettings', () => {
	const event = {} as Parameters<typeof loadPlan>[0];

	test('loadPlan asks for the plan', async () => {
		answer();
		expect((await loadPlan(event)).currency).toBe('EUR');
		expect(calls()).toEqual([`GET ${PLAN}`]);
	});

	test('before the first save the server decides about the currency', async () => {
		answer({ [`GET ${PLAN}`]: { ...structuredClone(short), isSetUp: false } });
		await saveSettings(event, 'USD', { extraPerMonth: 25 });
		expect(sent(`PUT ${SETTINGS}`)).toMatchObject({ currency: 'USD' });
	});

	test('merges into a freshly read plan', async () => {
		const fresh = structuredClone(short);
		Object.assign(fresh.realNumber, { guess: 910 });
		answer({ [`GET ${PLAN}`]: fresh, [`PUT ${SETTINGS}`]: fresh });
		await saveSettings(event, 'EUR', { extraPerMonth: 25 });
		expect(calls()).toEqual([`GET ${PLAN}`, `PUT ${SETTINGS}`]);
		expect(sent(`PUT ${SETTINGS}`)).toMatchObject({
			currency: 'EUR',
			guess: 910,
			extraPerMonth: 25
		});
	});

	test('does not write when the plan is in another currency than was shown', async () => {
		answer();
		await expect(saveSettings(event, 'USD', { extraPerMonth: 25 })).rejects.toBeInstanceOf(Error);
		expect(calls()).toEqual([`GET ${PLAN}`]);
		const result = await act('order', { currency: 'USD', fundingOrder: 'side_by_side' });
		expect(result).toMatchObject({ status: 409, data: { problem: changed, reload: true } });
	});
});

describe('order and confirmIncome', () => {
	test('saves the order', async () => {
		answer();
		const result = await act('order', { currency: 'EUR', fundingOrder: 'side_by_side' });
		expect(result).toEqual({ done: 'The order is saved.' });
		expect(sent(`PUT ${SETTINGS}`)).toMatchObject({ fundingOrder: 'side_by_side' });
	});

	test('a 409 asks for a reload', async () => {
		answer({
			[`PUT ${SETTINGS}`]: new FakeAPIError(
				409,
				'The plan is now in USD. Load it again before saving.'
			)
		});
		const result = await act('order', { currency: 'EUR', fundingOrder: 'side_by_side' });
		expect(result).toMatchObject({ status: 409, data: { problem: changed, reload: true } });
	});

	test('confirms the income with the amount', async () => {
		answer();
		const result = await act('confirmIncome', { currency: 'EUR', monthlyIncome: '3260' });
		expect(result).toEqual({ done: 'Your income is confirmed.' });
		expect(sent(`PUT ${SETTINGS}`)).toMatchObject({ monthlyIncome: 3260, confirmIncome: true });
	});

	test.each([
		['order', { currency: 'EUR', fundingOrder: 'biggest' }],
		['order', { fundingOrder: 'side_by_side' }],
		['confirmIncome', { currency: 'EUR', monthlyIncome: '' }],
		['confirmIncome', { currency: 'EUR', monthlyIncome: '-1' }],
		['saveTry', { currency: 'EUR' }],
		['saveTry', { currency: 'EUR', goalId: GOAL }],
		['saveTry', { currency: 'EUR', targetAmount: '100' }],
		['saveTry', { currency: 'EUR', goalId: GOAL, targetAmount: '0' }],
		['saveTry', { currency: 'EUR', goalId: GOAL, targetDate: '2027-02-30' }],
		['saveTry', { currency: 'EUR', goalId: GOAL, targetAmount: '10', extraPerMonth: 'x' }],
		['status', { goalId: 'g1', status: 'paused' }],
		['status', { goalId: GOAL, status: 'archived' }],
		['saveCost', { name: ' ', amount: '10', currency: 'EUR', month: '3' }],
		['saveCost', { name: 'x'.repeat(81), amount: '10', currency: 'EUR', month: '3' }],
		['saveCost', { name: 'Car', amount: '0', currency: 'EUR', month: '3' }],
		['saveCost', { name: 'Car', amount: '10', currency: 'euro', month: '3' }],
		['saveCost', { name: 'Car', amount: '10', currency: 'EUR', month: '13' }],
		['saveCost', { name: 'Car', amount: '10', currency: 'EUR', month: '1.5' }],
		['saveCost', { id: 'no', name: 'Car', amount: '10', currency: 'EUR', month: '3' }],
		['deleteCost', { id: 'no' }],
		['closeMonth', { month: '2027-13', amount: '10', currency: 'EUR' }],
		['closeMonth', { month: '2027-01', amount: '', currency: 'EUR' }],
		['correctBalance', { goalId: GOAL, balance: '', shown: '10' }],
		['correctBalance', { goalId: 'g1', balance: '1', shown: '10' }]
	] as [Name, Record<string, string>][])('%s refuses %o without a call', async (name, fields) => {
		answer();
		const result = await act(name, fields);
		expect(result.status).toBe(400);
		expect(result.data?.problem).toBeTruthy();
		expect(apiJSON).not.toHaveBeenCalled();
	});
});

describe('without an answer nobody knows whether a change is saved', () => {
	const lost = [new FakeAPIError(500, 'Internal Server Error'), new TypeError('fetch failed')];
	const order = { currency: 'EUR', fundingOrder: 'side_by_side' };
	const cost = { id: COST, name: 'Car', amount: '320', currency: 'EUR', month: '3' };
	const unsure = 'Could not check that your change is saved. It is safe to try again.';
	const half =
		'The goal is saved. Could not check that the monthly amount is too. It is safe to try again.';
	test.each<[Name, Record<string, string>, string, string]>([
		['order', order, `PUT ${SETTINGS}`, unsure],
		['order', order, `GET ${PLAN}`, unsure],
		['confirmIncome', { currency: 'EUR', monthlyIncome: '1' }, `PUT ${SETTINGS}`, unsure],
		['saveTry', { currency: 'EUR', extraPerMonth: '40' }, `PUT ${SETTINGS}`, unsure],
		[
			'saveTry',
			{ currency: 'EUR', goalId: GOAL, startedIn: 'EUR', targetDate: '2099-01-01' },
			PUT_GOAL,
			unsure
		],
		[
			'saveTry',
			{
				currency: 'EUR',
				goalId: GOAL,
				startedIn: 'EUR',
				targetDate: '2099-01-01',
				extraPerMonth: '40'
			},
			`PUT ${SETTINGS}`,
			half
		],
		[
			'status',
			{ goalId: GOAL, status: 'active' },
			'PATCH /v1/financial-goals/bulk',
			'Could not check that the goal changed. It is safe to try again.'
		],
		['saveCost', cost, `PUT /v1/yearly-costs/${COST}`, unsure],
		['deleteCost', { id: COST }, `DELETE /v1/yearly-costs/${COST}`, unsure],
		['correctBalance', { goalId: GOAL, balance: '1', shown: '2' }, PUT_GOAL, unsure]
	])('%s %o, lost at %s', async (name, fields, call, problem) => {
		for (const error of lost) {
			answer({ [call]: error });
			const result = await act(name, fields);
			expect(result).toMatchObject({ status: 502, data: { problem, reload: true } });
		}
	});
});

describe('saveTry', () => {
	const both = {
		currency: 'EUR',
		goalId: GOAL,
		startedIn: 'EUR',
		targetAmount: '2000',
		extraPerMonth: '40'
	};
	const answerSavings = (answers: Answers = {}) => answer({ [GET_GOAL]: savings, ...answers });

	test('saves the goal, then the monthly amount', async () => {
		answerSavings();
		expect(await act('saveTry', both)).toEqual({ done: 'Your changes are saved.' });
		expect(calls()).toEqual([GET_GOAL, PUT_GOAL, `GET ${PLAN}`, `PUT ${SETTINGS}`]);
		expect(sent(PUT_GOAL)).toMatchObject({ targetAmount: 2000, targetDate: '2099-12-01' });
		expect(sent(PUT_GOAL)).toMatchObject({ kind: 'savings', portfolioAllocations: [] });
		expect(sent(`PUT ${SETTINGS}`)).toMatchObject({ extraPerMonth: 40 });
	});

	test('keeps the portfolios and return of an invested goal', async () => {
		answer({ [GET_GOAL]: invest });
		await act('saveTry', both);
		expect(sent(PUT_GOAL)).toMatchObject({
			expectedAnnualReturn: 0.06,
			portfolioAllocations: invest.portfolioAllocations
		});
	});

	test('saves only what was touched', async () => {
		answerSavings();
		await act('saveTry', {
			currency: 'EUR',
			goalId: GOAL,
			startedIn: 'EUR',
			targetDate: '2028-06-01',
			targetAmount: ''
		});
		expect(calls()).toEqual([GET_GOAL, PUT_GOAL]);
		expect(sent(PUT_GOAL)).toMatchObject({ targetAmount: 2400, targetDate: '2028-06-01' });
		apiJSON.mockClear();
		await act('saveTry', { currency: 'EUR', extraPerMonth: '0' });
		expect(calls()).toEqual([`GET ${PLAN}`, `PUT ${SETTINGS}`]);
	});

	test('a goal that fails leaves the settings alone', async () => {
		answerSavings({ [PUT_GOAL]: new FakeAPIError(400, 'Target date must be in the future') });
		const result = await act('saveTry', { ...both, targetDate: '2020-01-01' });
		expect(result).toMatchObject({
			status: 400,
			data: { problem: 'Target date must be in the future' }
		});
		expect(calls()).toEqual([GET_GOAL, PUT_GOAL]);
	});

	test('says so when only the goal is saved, and asks for a reload', async () => {
		const problem = 'The goal is saved. The monthly amount is not. Try again.';
		answerSavings({ [`PUT ${SETTINGS}`]: new FakeAPIError(409, '') });
		expect(await act('saveTry', both)).toMatchObject({
			status: 409,
			data: { problem, reload: true }
		});
	});

	test('a goal that is in another currency by now keeps its price', async () => {
		answerSavings({ [GET_GOAL]: { ...savings, baseCurrency: 'USD' } });
		expect(await act('saveTry', both)).toMatchObject({
			status: 409,
			data: {
				problem: 'This goal changed in the meantime. Here is what it is now.',
				reload: true
			}
		});
		expect(calls()).toEqual([GET_GOAL]);
	});

	test('a debt takes no target amount', async () => {
		answer();
		const result = await act('saveTry', both);
		expect(result).toMatchObject({
			status: 422,
			data: { problem: 'A debt has no target amount to change' }
		});
		expect(calls()).toEqual([GET_GOAL]);
	});

	test('does not send a passed date the reader never touched', async () => {
		answer({ [GET_GOAL]: { ...savings, targetDate: '2020-01-01' } });
		const result = await act('saveTry', both);
		expect(result).toMatchObject({ status: 422, data: { problem: passed } });
		expect(calls()).toEqual([GET_GOAL]);
	});

	test.each([
		['2026-12-31', 422],
		['2027-01-01', undefined]
	])('on 31 December in UTC, the date %s answers %s', async (targetDate, status) => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T00:00:00Z') });
		answer({ [GET_GOAL]: { ...savings, targetDate } });
		const result = await act('saveTry', {
			currency: 'EUR',
			goalId: GOAL,
			startedIn: 'EUR',
			targetAmount: '10'
		});
		vi.useRealTimers();
		expect(result.status).toBe(status);
	});
});

describe('status', () => {
	test.each([
		['paused', 'The goal is parked.'],
		['active', 'The goal is active again.']
	])('sends %s in bulk', async (status, done) => {
		answer();
		expect(await act('status', { goalId: GOAL, status })).toEqual({ done });
		expect(sent('PATCH /v1/financial-goals/bulk')).toEqual({ goalIds: [GOAL], status });
	});

	test('the free limit offers Pro', async () => {
		answer({ 'PATCH /v1/financial-goals/bulk': upgrade });
		expect(await act('status', { goalId: GOAL, status: 'active' })).toMatchObject({
			status: 403,
			data: { problem: 'Free has no room for another active goal. Park one, or see Pro.' }
		});
	});

	test.each([
		[{ limit: 1 }, 'Free includes 1 active goal. Park one, or see Pro.'],
		[{ limit: 2 }, 'Free includes 2 active goals. Park one, or see Pro.'],
		[{ limit: 5 }, 'Free includes 5 active goals. Park one, or see Pro.'],
		[{ limit: '5' }, 'Free has no room for another active goal. Park one, or see Pro.'],
		['Forbidden', 'Free has no room for another active goal. Park one, or see Pro.']
	])('names the limit the server gave: %o', (body, problem) => {
		const error = new FakeAPIError(403, 'Upgrade required.', 'upgrade_required', body);
		expect(planProblem(error, 'x')).toEqual({ status: 403, problem });
	});

	test.each([
		new FakeAPIError(403, 'Upgrade required. feature=x'),
		new FakeAPIError(404, 'Not Found')
	])('a failure without a readable reason gets a plain sentence (%s)', async (error) => {
		answer({ 'PATCH /v1/financial-goals/bulk': error });
		const result = await act('status', { goalId: GOAL, status: 'active' });
		expect(result.data).toEqual({ problem: 'Could not change the goal. Try again.' });
	});
});

describe('a session that ended', () => {
	const gone = new FakeAPIError(401, 'Unauthorized');

	test('is said in an action, without a reload', async () => {
		answer({ 'PATCH /v1/financial-goals/bulk': gone });
		const result = await act('status', { goalId: GOAL, status: 'active' });
		expect(result.status).toBe(401);
		expect(result.data).toEqual({ problem: expired });
	});

	test('is said when closing a month', async () => {
		answer({ [`POST ${PLAN}/months/2027-01/close`]: gone });
		const result = await act('closeMonth', { month: '2027-01', amount: '1', currency: 'EUR' });
		expect(result.status).toBe(401);
		expect(result.data).toEqual({ problem: expired });
	});

	test('is said also when the goal was saved before it ended', async () => {
		answer({ [GET_GOAL]: savings, [`PUT ${SETTINGS}`]: gone });
		const fields = {
			currency: 'EUR',
			goalId: GOAL,
			startedIn: 'EUR',
			targetAmount: '10',
			extraPerMonth: '1'
		};
		expect((await act('saveTry', fields)).data).toEqual({ problem: expired });
	});
});

describe('a typed comma', () => {
	test('is refused, not read as another number', async () => {
		const fields = { name: 'Car', amount: '12,5', currency: 'EUR', month: '3' };
		expect((await act('saveCost', fields)).status).toBe(400);
		expect(apiJSON).not.toHaveBeenCalled();
	});
});

describe('yearly costs', () => {
	const cost = { name: ' Car insurance ', amount: '320', currency: 'EUR', month: '3' };
	const body = { name: 'Car insurance', amount: 320, currency: 'EUR', month: 3 };

	test('adds, changes and removes a cost', async () => {
		answer();
		expect(await act('saveCost', cost)).toEqual({ done: 'The yearly cost is saved.' });
		expect(sent('POST /v1/yearly-costs')).toEqual(body);
		await act('saveCost', { ...cost, id: COST });
		expect(sent(`PUT /v1/yearly-costs/${COST}`)).toEqual(body);
		expect(await act('deleteCost', { id: COST })).toEqual({ done: 'The yearly cost is removed.' });
		expect(calls()).toContain(`DELETE /v1/yearly-costs/${COST}`);
	});

	test('a 422 keeps the reason', async () => {
		const reason = 'You can have at most 100 yearly costs';
		answer({ 'POST /v1/yearly-costs': new FakeAPIError(422, reason) });
		expect(await act('saveCost', cost)).toMatchObject({ status: 422, data: { problem: reason } });
	});

	test.each([new FakeAPIError(500, 'Internal Server Error'), new TypeError('fetch failed')])(
		'a lost answer to a new cost asks to look first (%s)',
		async (error) => {
			answer({ 'POST /v1/yearly-costs': error });
			const added = await act('saveCost', cost);
			expect(added.status).toBe(502);
			expect(added.data).toEqual({
				problem: 'Could not check that the cost is saved. Look at the list before you try again.',
				reload: true
			});
		}
	);

	test('a cost that is gone already counts as removed', async () => {
		answer({
			[`DELETE /v1/yearly-costs/${COST}`]: new FakeAPIError(404, 'Yearly cost not found')
		});
		expect(await act('deleteCost', { id: COST })).toEqual({ done: 'The yearly cost is removed.' });
	});
});

describe('closeMonth', () => {
	const CLOSE = `POST ${PLAN}/months/2027-01/close`;
	const fields = { month: '2027-01', amount: '514', currency: 'EUR', transfersDone: 'on' };
	const list = [
		goal,
		{ ...goal, id: COST, status: 'paused' },
		{ ...goal, id: 'x', kind: 'savings' }
	];

	test('closes the month and lists the active debts', async () => {
		answer({ [CLOSE]: close, 'GET /v1/financial-goals': list });
		expect(await act('closeMonth', fields)).toEqual({
			done: 'The month is closed.',
			closed: close,
			debts: [{ id: GOAL, name: 'Card', balance: 2400.1234, currency: 'EUR' }]
		});
		expect(sent(CLOSE)).toEqual({
			transfersDone: true,
			spendingNormal: false,
			yearlyCostsKnown: false,
			amount: 514,
			currency: 'EUR'
		});
	});

	test('stays closed when the goals cannot be listed', async () => {
		answer({ [CLOSE]: close, 'GET /v1/financial-goals': new FakeAPIError(503, '') });
		expect(await act('closeMonth', fields)).toMatchObject({ closed: close, debts: [] });
	});

	test.each([
		['on', true],
		['true', true],
		['false', false],
		['off', false],
		['', false]
	])('reads the checkbox value %j as %s', async (value, expected) => {
		answer({ [CLOSE]: close });
		await act('closeMonth', { ...fields, transfersDone: value });
		expect(sent(CLOSE).transfersDone).toBe(expected);
	});

	test.each([400, 422, 429])('after a %s nothing was closed', async (status) => {
		answer({ [CLOSE]: new FakeAPIError(status, decodeError) });
		const result = await act('closeMonth', fields);
		expect(result.status).toBe(status);
		expect(result.data).toEqual({ problem: 'Could not close the month. Try again.' });
	});

	test('a 409 gives the reason and asks for a reload', async () => {
		const reason = '2027-01 has not started yet. Close it from its first day on.';
		answer({ [CLOSE]: new FakeAPIError(409, reason) });
		const result = await act('closeMonth', fields);
		expect(result).toMatchObject({ status: 409, data: { problem: reason, reload: true } });
		expect(calls()).toEqual([CLOSE]);
	});

	test.each([new FakeAPIError(500, 'Internal Server Error'), new TypeError('fetch failed')])(
		'a lost answer asks for a reload (%s)',
		async (error) => {
			answer({ [CLOSE]: error });
			expect(await act('closeMonth', fields)).toMatchObject({
				status: 502,
				data: { problem: PLAN_TEXT.closeUnknown, reload: true }
			});
		}
	);
});

describe('emailWorkbook', () => {
	const MAIL = `POST ${PLAN}/workbook/email`;
	const mail = async (locale = 'en') =>
		(await planActions.emailWorkbook({ locals: { locale } } as unknown as Parameters<
			typeof planActions.emailWorkbook
		>[0])) as unknown;

	test.each(['en', 'pt-PT'])('sends the file in the language of the page: %s', async (locale) => {
		answer({ [MAIL]: undefined });
		expect(await mail(locale)).toEqual({ done: 'Sent to your email address.' });
		expect(calls()).toEqual([MAIL]);
		expect(apiJSON.mock.calls[0].slice(3)).toEqual([undefined, { query: { lang: locale } }]);
	});

	const unknown = 'Could not check that the file is sent. Look at your email before you try again.';
	const failed = 'Could not send the file. Try again later, or download it.';
	test.each([
		[new FakeAPIError(401, ''), 401, expired],
		[
			new FakeAPIError(409, 'Confirm your email address first.'),
			409,
			'Confirm your email address first, then try again.'
		],
		[
			new FakeAPIError(409, 'You asked for this file a moment ago. Try again in a minute.'),
			409,
			'You asked for this file a moment ago. Try again in a minute.'
		],
		[
			new FakeAPIError(429, 'Too many requests'),
			429,
			'You have asked for this file five times today. Try again tomorrow, or download it.'
		],
		[new FakeAPIError(503, 'Unable to send email right now.'), 502, failed],
		[new FakeAPIError(500, 'pq: no such table'), 502, failed],
		[new FakeAPIError(502, ''), 502, unknown],
		[new FakeAPIError(504, ''), 502, unknown],
		[new TypeError('fetch failed'), 502, unknown]
	])('%o', async (error, status, problem) => {
		answer({ [MAIL]: error });
		// Without `reload`: nothing of the plan changed.
		expect(await mail()).toMatchObject({ status, data: { problem } });
		expect(await mail()).not.toHaveProperty('data.reload');
	});
});

describe('correctBalance', () => {
	const done = { done: 'The balance is saved.' };

	test('sends a corrected balance', async () => {
		answer();
		const result = await act('correctBalance', {
			goalId: GOAL,
			balance: '2100',
			shown: '2400.1234'
		});
		expect(result).toEqual(done);
		expect(sent(PUT_GOAL)).toMatchObject({ debtBalance: 2100, kind: 'debt' });
	});

	test('sends nothing when the balance is the one shown', async () => {
		answer();
		const fields = { goalId: GOAL, balance: '2400.12', shown: '2400.1234' };
		expect(await act('correctBalance', fields)).toEqual(done);
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test.each([
		['2400.11', '2400.12'],
		['2400.13', '2400.12']
	])('sends a correction of one cent (%s for %s)', async (balance, shown) => {
		answer();
		await act('correctBalance', { goalId: GOAL, balance, shown });
		expect(sent(PUT_GOAL)).toMatchObject({ debtBalance: Number(balance) });
	});

	test('does not send a passed date along', async () => {
		answer({ [GET_GOAL]: { ...goal, targetDate: '2020-01-01' } });
		const result = await act('correctBalance', { goalId: GOAL, balance: '1', shown: '2' });
		expect(result).toMatchObject({ status: 422, data: { problem: passed } });
		expect(calls()).toEqual([GET_GOAL]);
	});

	test('the page knows a refusal about the date', () => {
		expect(isDateRefusal(PLAN_TEXT.datePassed)).toBe(true);
		expect(SHOWN_REASONS.filter(isDateRefusal)).toEqual(['Target date must be in the future']);
		expect(isDateRefusal(PLAN_TEXT.balanceFailed)).toBe(false);
	});

	test('does not give a balance to a goal that is no debt', async () => {
		answer({ [`GET /v1/financial-goals/${GOAL}`]: { ...goal, kind: 'savings' } });
		const result = await act('correctBalance', { goalId: GOAL, balance: '1', shown: '2' });
		expect(result.status).toBe(400);
		expect(calls()).not.toContain(PUT_GOAL);
	});
});

describe('Portuguese', () => {
	const entries: Record<string, string> = catalogue;
	const patterns: Record<string, string> = sentences;

	test.each([...Object.values(PLAN_TEXT), ...SHOWN_REASONS])('has %s', (text) => {
		expect(entries[text]).toBeTruthy();
	});

	test.each([...SHOWN_PATTERNS])('has a pattern for %s', (text) => {
		expect(patterns[text]).toBeTruthy();
	});

	test.each([
		'Portfolio not found',
		'Goal amounts or rates are out of range',
		'Expected return must remain within one percentage point of the selected risk profile',
		'A savings rate must be between 0% and 10%',
		"This goal already has history in EUR, so its currency can't change. Create a new goal for another currency."
	])('passes on the reason %s', (reason) => {
		expect(readableReason(new FakeAPIError(422, reason))).toBe(reason);
	});

	test.each([
		decodeError,
		'Invalid goal ids',
		'x has not started yet. Close it from its first day on.'
	])('does not pass on %s', (reason) => {
		expect(planProblem(new FakeAPIError(400, reason), 'x')).toEqual({ status: 400, problem: 'x' });
	});

	test.each([
		[
			'2027-01 is closed already, with the amount you confirmed then. Load the plan again.',
			'O mês de 2027-01 já está fechado, com o montante que confirmou na altura. Carregue o plano novamente.'
		],
		[
			'2027-01 has not started yet. Close it from its first day on.',
			'O mês de 2027-01 ainda não começou. Feche-o a partir do primeiro dia.'
		],
		[
			'The plan is on 2027-02 now. Load it again.',
			'O plano já está em 2027-02. Carregue-o novamente.'
		],
		[
			'The plan is now in USD. Load it again before closing the month.',
			'O plano está agora em USD. Carregue-o novamente antes de fechar o mês.'
		],
		[
			"This goal already has history in EUR, so its currency can't change. Create a new goal for another currency.",
			'Este objetivo já tem histórico em EUR, por isso a moeda não pode mudar. Crie um novo objetivo para outra moeda.'
		]
	])('translates %s', (text, expected) => {
		expect(translateLabel('pt-PT', text)).toBe(expected);
	});

	test('planProblem answers a refusal in one shape', () => {
		expect(planProblem(new FakeAPIError(422, 'This currency is not supported'), 'x')).toEqual({
			status: 422,
			problem: 'This currency is not supported'
		});
	});
});

describe('saveNumbers', () => {
	const save = async (fields: Record<string, string>, answers: Answers = {}) => {
		answer({ [`PUT ${SETTINGS}`]: short, ...answers });
		const body = new FormData();
		for (const [key, value] of Object.entries(fields)) body.append(key, value);
		const request = new Request('http://x/goals/setup', { method: 'POST', body });
		return saveNumbers({ request } as unknown as Parameters<typeof saveNumbers>[0]);
	};
	const put = () => sent(`PUT ${SETTINGS}`);
	const stored = (real: object = {}, more: object = {}) => {
		const plan = structuredClone(short);
		Object.assign(plan.realNumber, real);
		return {
			[`GET ${PLAN}`]: { ...plan, extraPerMonth: 50, fundingOrder: 'side_by_side', ...more }
		};
	};

	test('confirms the income, and leaves untouched spending alone', async () => {
		const result = await save({ currency: 'EUR', monthlyIncome: '3260.123456' }, stored());
		expect(result).toEqual({ done: 'Your numbers are saved.', plan: short });
		expect(put()).toEqual({
			currency: 'EUR',
			monthlyIncome: 3260.123456,
			confirmIncome: true,
			guess: 700,
			extraPerMonth: 50,
			fundingOrder: 'side_by_side'
		});
	});

	test('sends what was changed, and spending that was entered before', async () => {
		await save({ currency: 'EUR', guess: '800', monthlyIncome: '3000', monthlySpending: '2100' });
		expect(put()).toMatchObject({ guess: 800, monthlyIncome: 3000, monthlySpending: 2100 });
		apiJSON.mockClear();
		const entered = { spendingSource: 'entered', monthlySpending: 1999.5 };
		await save({ currency: 'EUR', monthlyIncome: '3000' }, stored(entered));
		expect(put()).toMatchObject({ monthlySpending: 1999.5 });
	});

	test('an emptied field clears, and an income that is not there is not confirmed', async () => {
		await save(
			{ currency: 'EUR', guess: '', monthlyIncome: '', monthlySpending: '' },
			stored({ incomeSource: 'entered', spendingSource: 'entered' })
		);
		expect(put()).toMatchObject({ guess: null, monthlyIncome: null, monthlySpending: null });
		expect(put()).not.toHaveProperty('confirmIncome');
	});

	test('0 is an amount', async () => {
		await save({ currency: 'EUR', monthlyIncome: '0' });
		expect(put()).toMatchObject({ monthlyIncome: 0, confirmIncome: true });
	});

	test.each<Record<string, string>>([
		{},
		{ currency: 'EUR', monthlyIncome: 'abc' },
		{ currency: 'EUR', guess: '-1' },
		{ currency: 'eur', monthlyIncome: '1' }
	])('sends nothing it cannot read: %o', async (fields) => {
		const problem = 'Could not read your numbers. Enter them again.';
		expect(await save(fields)).toMatchObject({ status: 400, data: { problem } });
		expect(apiJSON).not.toHaveBeenCalled();
	});

	const moved = "Your plan is in %@. That can't be changed here.";
	test('another currency than the plan has, once it is set up', async () => {
		const result = await save({ currency: 'USD', monthlyIncome: '1' });
		expect(result).toMatchObject({ status: 409, data: { problem: moved, reload: true } });
		expect(put()).toBeUndefined();
	});

	test('another currency that the server does not take', async () => {
		const reason = 'The plan is now in EUR. Load it again before saving.';
		const result = await save(
			{ currency: 'USD', monthlyIncome: '1' },
			{ ...stored({}, { isSetUp: false }), [`PUT ${SETTINGS}`]: new FakeAPIError(409, reason) }
		);
		expect(put()).toMatchObject({ currency: 'USD' });
		expect(result).toMatchObject({ status: 409, data: { problem: moved, reload: true } });
	});

	test.each([new TypeError('fetch failed'), new FakeAPIError(503, '')])(
		'no answer: they may be saved, and saving again is safe',
		async (failure) => {
			const result = await save(
				{ currency: 'EUR', monthlyIncome: '1' },
				{ [`PUT ${SETTINGS}`]: failure }
			);
			const problem = 'Could not check that your numbers are saved. It is safe to save them again.';
			expect(result).toMatchObject({ status: 502, data: { problem, reload: true } });
		}
	);

	test('a refusal, and a session that expired', async () => {
		const out = 'An amount of the plan is out of range';
		const fields = { currency: 'EUR', monthlyIncome: '1' };
		expect(await save(fields, { [`PUT ${SETTINGS}`]: new FakeAPIError(422, out) })).toMatchObject({
			status: 422,
			data: { problem: out }
		});
		expect(await save(fields, { [`GET ${PLAN}`]: new FakeAPIError(401, '') })).toMatchObject({
			status: 401,
			data: { problem: expired }
		});
	});
});
