import { beforeEach, describe, expect, test, vi } from 'vitest';
import catalogue from '#lib/i18n/pt-PT.json';
import { translateLabel } from '#lib/i18n/index.js';
import short from './__fixtures__/short.json';
import close from './__fixtures__/close.json';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason: string,
		public code?: string
	) {
		super(reason);
	}
}
const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	isAPIError: (e: unknown) => e instanceof FakeAPIError
}));

const { loadPlan, saveSettings, planActions, planProblem, PLAN_TEXT } =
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
	targetDate: '2027-12-01',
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

describe('saveTry', () => {
	const both = { currency: 'EUR', goalId: GOAL, targetAmount: '2000', extraPerMonth: '40' };
	const PUT_GOAL = `PUT /v1/financial-goals/${GOAL}`;
	const GET_GOAL = `GET /v1/financial-goals/${GOAL}`;

	test('saves the goal, then the monthly amount', async () => {
		answer();
		expect(await act('saveTry', both)).toEqual({ done: 'Your changes are saved.' });
		expect(calls()).toEqual([GET_GOAL, PUT_GOAL, `GET ${PLAN}`, `PUT ${SETTINGS}`]);
		expect(sent(PUT_GOAL)).toMatchObject({ targetAmount: 2000, targetDate: '2027-12-01' });
		expect(sent(PUT_GOAL)).not.toHaveProperty('debtBalance');
		expect(sent(`PUT ${SETTINGS}`)).toMatchObject({ extraPerMonth: 40 });
	});

	test('saves only what was touched', async () => {
		answer();
		await act('saveTry', {
			currency: 'EUR',
			goalId: GOAL,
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
		answer({ [PUT_GOAL]: new FakeAPIError(400, 'Target date must be in the future') });
		const result = await act('saveTry', both);
		expect(result).toMatchObject({
			status: 400,
			data: { problem: 'Target date must be in the future' }
		});
		expect(calls()).toEqual([GET_GOAL, PUT_GOAL]);
	});

	test('says so when only the goal is saved', async () => {
		const problem = 'The goal is saved. The monthly amount is not. Try again.';
		answer({ [`PUT ${SETTINGS}`]: new FakeAPIError(500, 'Internal Server Error') });
		expect(await act('saveTry', both)).toMatchObject({ status: 502, data: { problem } });
		answer({ [`PUT ${SETTINGS}`]: new FakeAPIError(409, '') });
		expect(await act('saveTry', both)).toMatchObject({
			status: 409,
			data: { problem, reload: true }
		});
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
			data: { problem: 'Free includes two active goals. Park one, or see Pro.' }
		});
	});

	test.each([
		new FakeAPIError(500, 'Internal Server Error'),
		new FakeAPIError(502, ''),
		new FakeAPIError(403, 'Upgrade required. feature=x'),
		new FakeAPIError(404, 'Not Found'),
		new TypeError('fetch failed')
	])('a failure without a readable reason gets a plain sentence (%s)', async (error) => {
		answer({ 'PATCH /v1/financial-goals/bulk': error });
		const result = await act('status', { goalId: GOAL, status: 'active' });
		expect(result.data).toEqual({ problem: 'Could not change the goal. Try again.' });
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

describe('correctBalance', () => {
	const PUT_GOAL = `PUT /v1/financial-goals/${GOAL}`;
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

	test('does not give a balance to a goal that is no debt', async () => {
		answer({ [`GET /v1/financial-goals/${GOAL}`]: { ...goal, kind: 'savings' } });
		const result = await act('correctBalance', { goalId: GOAL, balance: '1', shown: '2' });
		expect(result.status).toBe(400);
		expect(calls()).not.toContain(PUT_GOAL);
	});
});

describe('Portuguese', () => {
	const entries: Record<string, string> = catalogue;

	test.each([
		...Object.values(PLAN_TEXT),
		'Save the settings of the plan before you close a month.',
		'A goal was deleted in the meantime. Load the plan again.',
		'A yearly cost needs a name of at most 80 characters',
		'The name of a yearly cost has a character that is not allowed',
		'The amount of a yearly cost is out of range',
		'This currency is not supported',
		'The month of a yearly cost must be between 1 and 12',
		'You can have at most 100 yearly costs',
		'Target date must be in the future',
		'The target amount is out of range',
		'A debt has no target amount to change',
		'An amount of the plan is out of range',
		'Send the monthly income you confirm',
		'The amount is out of range',
		"A debt's rate, minimum payment or balance is out of range",
		'Financial goal not found',
		'Yearly cost not found',
		'Active goal allocations for a portfolio cannot exceed 100%',
		'Bulk activation would allocate more than 100% of a portfolio'
	])('has %s', (text) => {
		expect(entries[text]).toBeTruthy();
	});

	test.each([
		[
			'2027-01 is closed already, with the amount you confirmed then. Load the plan again.',
			'2027-01 já está fechado, com o montante que confirmou na altura. Carregue o plano novamente.'
		],
		[
			'2027-01 has not started yet. Close it from its first day on.',
			'2027-01 ainda não começou. Feche-o a partir do primeiro dia.'
		],
		[
			'The plan is on 2027-02 now. Load it again.',
			'O plano já está em 2027-02. Carregue-o novamente.'
		],
		[
			'The plan is now in USD. Load it again before closing the month.',
			'O plano está agora em USD. Carregue-o novamente antes de fechar o mês.'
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
