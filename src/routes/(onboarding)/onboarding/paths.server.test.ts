import { isActionFailure, isRedirect, type Cookies, type RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { amountsOf } from '#lib/features/auth-onboarding/onboarding/budget.js';
import { parseExpensesMonth } from '#lib/features/money/expenses/month.js';
import { defaultPillarCards } from '#lib/features/money/expenses/planner.server.js';
import { translator, type Locale } from '#lib/i18n/index.js';
import { Session, type SessionData } from '#lib/server/session.js';
import { actions as budgetActions, load as openBudget } from './budget/+page.server.js';
import { POST as complete } from './complete/+server.js';
import { actions as holdingsActions, load as openHoldings } from './import/+page.server.js';
import { actions as csvActions, load as openCSV } from './import/csv/+page.server.js';
import { actions as typedActions, load as openTyped } from './import/manual/+page.server.js';
import { load as openResult } from './done/+page.server.js';
import { POST as skip } from './skip/+server.js';

// The first step and its end: the real pages and session, over a backend that remembers.

vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://backend.test' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

const IMPORT = '/onboarding/import';
const BUDGET = '/onboarding/budget';
const DONE = '/onboarding/done';
const TODAY = '/dashboard';
const JOIN = '/groups/join/abc';
const NOW = new Date('2027-01-15T12:00:00Z');

interface Snapshot {
	netSalary: number;
	targetShares: Record<string, number>;
	currencyCode: string;
}
let account: { step: string | null; finished: boolean; goal: string };
/** The budget of this month. */
let month: Snapshot | null;
/** The holdings in the default portfolio. */
let held: { symbol: string; shares: number; buyPrice: number; currency?: string | null }[];
/** What the API says, by "METHOD path", in place of the usual. An Error is no answer at all. */
let says: Record<string, unknown>;
let calls: {
	call: string;
	query: string;
	body: unknown;
	language: string | null;
	signal?: AbortSignal | null;
}[];
let jar: Map<string, string>;

const profile = (effective: string) => ({
	userProfile: { effectiveDisplayCurrency: effective, displayCurrencySource: 'locale' }
});

function usual(call: string, body: unknown): unknown {
	switch (call) {
		case 'GET /v1/onboarding':
			return {
				funnelStep: account.step,
				funnelCompletedAt: account.finished ? '2027-01-01T00:00:00Z' : null
			};
		case 'GET /v1/onboarding/answers':
			return { goal: account.goal, updatedAt: '2027-01-01T00:00:00Z' };
		case 'PATCH /v1/onboarding': {
			const patch = body as { funnelStep?: string; funnelCompleted?: boolean };
			if (patch.funnelStep) account.step = patch.funnelStep;
			if (patch.funnelCompleted) account.finished = true;
			return {};
		}
		case 'GET /v1/budget/snapshots':
			return month ? [month] : [];
		case 'POST /v1/budget/snapshots':
			// Parts that are not sent are gone, and the rest of what is not sent stays.
			month = { ...month, ...(body as Snapshot) };
			return month;
		case 'GET /v1/users':
			return profile('GBP');
		case 'POST /v1/stocks/bulk':
			return { created: 1, failed: 0, results: [{ index: 0, stock: {} }] };
		case 'GET /v1/stocks':
			return held;
		case 'GET /v1/brokers':
			return [{ provider: 'generic' }];
		default:
			return {};
	}
}

beforeEach(async () => {
	vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
	account = { step: 'paywall', finished: false, goal: 'control_spending' };
	month = null;
	held = [];
	says = {};
	calls = [];
	jar = new Map();
	for (const level of ['warn', 'error'] as const)
		vi.spyOn(console, level).mockImplementation(() => {});
	vi.stubGlobal('fetch', (input: URL | Request, init?: RequestInit) => {
		const whole = input instanceof Request ? input : undefined;
		const { pathname, search } = new URL(whole?.url ?? (input as URL));
		const call = `${whole?.method ?? init!.method} ${pathname}`;
		const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
		const language = new Headers(init?.headers).get('accept-language');
		calls.push({ call, query: search, body, language, signal: init?.signal });
		const answer = says[call];
		const said = typeof answer === 'function' ? (answer(search) as unknown) : answer;
		if (said instanceof Error) return Promise.reject(said);
		if (said instanceof Response) return Promise.resolve(said.clone());
		return Promise.resolve(Response.json(said ?? usual(call, body)));
	});
	await marks({});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const cookies = {
	get: (name: string) => jar.get(name),
	getAll: () => [...jar].map(([name, value]) => ({ name, value })),
	set: (name: string, value: string) => void jar.set(name, value),
	delete: (name: string) => void jar.delete(name)
} as unknown as Cookies;
const session = () =>
	Session.load(cookies, { secret: 'test-secret', secure: false, idleMinutes: 120 });
/** Past Free or Pro, and what else the session holds. */
async function marks(more: SessionData['flags']) {
	jar.clear();
	const s = await session();
	s.data.flags = {
		onboardingQuestionnaireComplete: true,
		onboardingPaywallComplete: true,
		...more
	};
	await s.save();
}
const flag = async (key: string) => (await session()).get(key);
/** The browser has read what to report. */
async function reported() {
	const s = await session();
	const event = s.get('posthogCaptureEvent');
	const props = s.get('posthogCaptureProps');
	await s.remove('posthogCaptureEvent', 'posthogCaptureProps');
	return [event, props];
}

type Handler = (event: never) => unknown;
type Form = Record<string, string> | FormData;
/** Where it sends the reader, or what it answers. */
async function run(
	handler: Handler,
	address: string,
	form?: Form,
	locale: Locale = 'en'
): Promise<unknown> {
	const url = new URL(address, 'http://x');
	const event = {
		url,
		request: new Request(url, {
			method: form ? 'POST' : 'GET',
			headers: { 'accept-language': 'en-US' },
			body: form instanceof FormData ? form : form ? new URLSearchParams(form) : undefined
		}),
		cookies,
		locals: { session: await session(), locale, t: translator(locale) },
		getClientAddress: () => '192.0.2.1'
	} as unknown as RequestEvent;
	try {
		return await handler(event as never);
	} catch (thrown) {
		if (isRedirect(thrown)) return thrown.location;
		throw thrown;
	}
}
/** What each part of the month comes to on the page of the expenses. */
const inExpenses = () =>
	defaultPillarCards(
		parseExpensesMonth(''),
		month!.netSalary,
		month!.targetShares,
		{},
		{},
		String
	).map(({ target }) => Number(target));
const made = (call: string) => calls.filter((one) => one.call === call);
const leave = (form: Form = {}) => run(complete, '/onboarding/complete', form);

describe('the budget', () => {
	const open = (step = '') => run(openBudget, BUDGET + step);
	const go = (step: string, form: Form) =>
		run(budgetActions.default, `${BUDGET}?step=${step}`, form);
	const save = (more: Record<string, string> = {}) =>
		go('split', {
			at: 'split',
			pay: '2,600',
			currency: 'EUR',
			share_fundamentals: '50',
			share_futureYou: '30',
			share_fun: '20',
			...more
		});
	const RESULT = `${DONE}?from=budget`;

	test('the pay goes from step to step in the form, never in the address', async () => {
		await marks({ onboardingCurrency: 'EUR' });
		expect(await open()).toMatchObject({ screen: 'pay', currency: 'EUR' });

		const split = await go('split', { at: 'pay', pay: '2,600', currency: 'EUR' });
		expect(split).toEqual({
			screen: 'split',
			pay: '2,600',
			currency: 'EUR',
			shares: { fundamentals: '', futureYou: '', fun: '' }
		});
		expect(made('POST /v1/budget/snapshots')).toEqual([]);

		expect(await save()).toBe(RESULT);
		expect(made('POST /v1/budget/snapshots').map(({ body }) => body)).toEqual([
			{
				monthStart: '2027-01-01',
				netSalary: 2600,
				targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 },
				currencyCode: 'EUR'
			}
		]);
	});

	test('a saved budget ends onboarding, and it is said once', async () => {
		await save();
		expect(account.finished).toBe(true);
		expect(await reported()).toEqual(['onboarding_completed', '{"via":"budget"}']);

		calls = [];
		expect(await leave()).toBe(TODAY);
		expect(calls).toEqual([]);
		expect(await reported()).toEqual([undefined, undefined]);
	});

	test('no amount is reported or logged', async () => {
		says['POST /v1/budget/snapshots'] = Response.json({}, { status: 400 });
		await save();
		delete says['POST /v1/budget/snapshots'];
		await save();
		const logged = [console.warn, console.error].flatMap((log) => vi.mocked(log).mock.calls);
		expect(logged.length).toBeGreaterThan(0);
		expect(JSON.stringify([logged, await reported()])).not.toMatch(/2,?600|0\.5|50|30|20/);
	});

	test('back at the pay, everything is as it was typed', async () => {
		const back = await go('pay', { pay: '2,600', currency: 'EUR', share_fundamentals: '45,5' });
		expect(back).toEqual({
			screen: 'pay',
			pay: '2,600',
			currency: 'EUR',
			shares: { fundamentals: '45,5', futureYou: '', fun: '' }
		});
		expect(calls).toEqual([]);
	});

	const MISSING = 'Enter your monthly take-home pay.';
	const UNREADABLE = 'Enter an amount like 2,600.';
	test.each([
		['', MISSING],
		['0', MISSING],
		['a lot', UNREADABLE],
		['-5', UNREADABLE],
		['$2600', UNREADABLE]
	])('%j is not a pay', async (pay, problem) => {
		for (const at of ['pay', 'split']) {
			const said = await go('split', { at, pay, currency: 'EUR' });
			expect(isActionFailure(said)).toBe(true);
			expect(said).toMatchObject({
				status: 422,
				data: { screen: 'pay', pay, wrong: 'pay', problem }
			});
		}
		expect(made('POST /v1/budget/snapshots')).toEqual([]);
	});

	test('the example is an amount as the reader writes one', async () => {
		const said = await run(
			budgetActions.default,
			`${BUDGET}?step=split`,
			{ at: 'pay', pay: 'a lot', currency: 'EUR' },
			'pt-PT'
		);
		expect(said).toMatchObject({ data: { problem: 'Enter an amount like 2600.' } });
	});

	test.each<[Record<string, string>]>([
		[{ share_fun: '19' }],
		[{ share_fun: '21' }],
		[{ share_fun: 'some' }],
		[{ share_fundamentals: '', share_futureYou: '', share_fun: '' }]
	])('%j is not a split', async (shares) => {
		const said = await save(shares);
		expect(said).toMatchObject({
			status: 422,
			data: { screen: 'split', pay: '2,600', currency: 'EUR', wrong: 'split' }
		});
		expect((said as { data: { shares: object } }).data.shares).toMatchObject(
			Object.fromEntries(Object.entries(shares).map(([key, typed]) => [key.slice(6), typed]))
		);
		expect(made('POST /v1/budget/snapshots')).toEqual([]);
		expect(account.finished).toBe(false);
	});

	test('a third three times is all of it', async () => {
		const third = { share_fundamentals: '33,3', share_futureYou: '33.3', share_fun: '33.3' };
		expect(await save(third)).toBe(RESULT);
	});

	test.each<[string, string[], number[]]>([
		['2600', ['33.3', '33.3', '33.3'], [865.8, 865.8, 865.8]],
		// The cent that rounding leaves over.
		['1850.50', ['33.3', '33.3', '33.4'], [616.22, 616.22, 618.06]],
		['50.50', ['29', '29', '42'], [14.65, 14.65, 21.2]]
	])('%s in %j is the same on the result as at the split', async (pay, typed, amounts) => {
		const [share_fundamentals, share_futureYou, share_fun] = typed;
		await save({ pay, share_fundamentals, share_futureYou, share_fun });
		expect(amountsOf(Number(pay), typed.map(Number), 'EUR')).toEqual(amounts);
		const [fundamentals, futureYou, fun] = amounts;
		expect(await run(openResult, RESULT)).toMatchObject({
			budget: { fundamentals, futureYou, fun }
		});
		for (const [i, amount] of inExpenses().entries())
			expect(Math.abs(amount - amounts[i])).toBeLessThan(0.011);
	});

	test.each(['0', ''])('a part at %j is stored as 0, and the expenses show that', async (fun) => {
		await save({ share_fundamentals: '80', share_futureYou: '20', share_fun: fun });
		expect(month!.targetShares).toEqual({ fundamentals: 0.8, futureYou: 0.2, fun: 0 });
		expect(inExpenses()).toEqual([2080, 520, 0]);
	});

	describe('the currency', () => {
		test.each<[string, SessionData['flags'], unknown, string]>([
			['is the one chosen in onboarding', { onboardingCurrency: 'CHF' }, undefined, 'CHF'],
			['else the one of the profile', {}, undefined, 'GBP'],
			['else the one of the browser', {}, new Error('down'), 'USD']
		])('%s', async (_name, flags, said, currency) => {
			await marks(flags);
			if (said) says['GET /v1/users'] = said;
			expect(await open()).toMatchObject({ currency });
			expect(made('GET /v1/users')).toHaveLength(flags.onboardingCurrency ? 0 : 1);
		});

		test('is the one that was shown, whatever happened since', async () => {
			await marks({ onboardingCurrency: 'CHF' });
			await save({ currency: 'EUR' });
			expect(month).toMatchObject({ currencyCode: 'EUR' });
		});

		test('that is not one is looked up again', async () => {
			await marks({ onboardingCurrency: 'CHF' });
			await save({ currency: 'euro' });
			expect(month).toMatchObject({ currencyCode: 'CHF' });
		});
	});

	describe('a month that already has one', () => {
		const phone = () => ({
			netSalary: 3100,
			targetShares: { fundamentals: 0.6, futureYou: 0.4 },
			currencyCode: 'USD'
		});

		test.each<[string, () => Promise<unknown>]>([
			['on opening the page', () => open()],
			['on opening the split', () => open('?step=split')],
			['after the pay', () => go('split', { at: 'pay', pay: '2600', currency: 'EUR' })],
			['on saving', () => save()]
		])('is shown and left as it is: %s', async (_name, arrive) => {
			month = phone();
			expect(await arrive()).toBe(RESULT);
			expect(month).toEqual(phone());
			expect(made('POST /v1/budget/snapshots')).toEqual([]);
			expect(account.finished).toBe(true);
			expect(await reported()).toEqual(['onboarding_completed', '{"via":"budget"}']);
		});

		test('is asked for by the month', async () => {
			await open();
			expect(made('GET /v1/budget/snapshots')[0].query).toBe('?year=2027&month=1');
		});

		test('is not stored as a step that is still open', async () => {
			month = phone();
			await open();
			expect(made('PATCH /v1/onboarding').map(({ body }) => body)).toEqual([
				{ funnelCompleted: true }
			]);
		});

		const made50 = { fundamentals: 0.5, futureYou: 0.2, fun: 0.3 };
		test.each<[string, Snapshot['targetShares']]>([
			['the parts that the API makes for a first expense', made50],
			['none, which reads the same', {}],
			['the same as percentages', { fundamentals: 50, futureYou: 20, fun: 30 }]
		])('is not one without a pay and with %s', async (_name, targetShares) => {
			month = { netSalary: 0, targetShares, currencyCode: 'EUR' };
			expect(await open()).toMatchObject({ screen: 'pay' });
			expect(await save()).toBe(RESULT);
			expect(month).toMatchObject({ netSalary: 2600 });
		});

		test.each<[string, Snapshot['targetShares']]>([
			['another split', { fundamentals: 0.6, futureYou: 0.2, fun: 0.2 }],
			['a part left out', { fundamentals: 0.7, futureYou: 0.3, fun: 0 }],
			['parts of its own', { travel: 1 }],
			['a part besides the usual', { ...made50, travel: 0 }]
		])('is one with %s, also without a pay', async (_name, targetShares) => {
			month = { netSalary: 0, targetShares, currencyCode: 'EUR' };
			expect(await open()).toBe(RESULT);
			expect(await save()).toBe(RESULT);
			expect(month).toMatchObject({ netSalary: 0, targetShares });
			expect(made('POST /v1/budget/snapshots')).toEqual([]);
		});

		describe('only for its expenses, in another currency', () => {
			beforeEach(async () => {
				await marks({ onboardingCurrency: 'EUR' });
				month = { netSalary: 0, targetShares: made50, currencyCode: 'USD' };
			});

			test('is read in any capitals', async () => {
				month!.currencyCode = ' usd';
				expect(await open()).toMatchObject({ screen: 'pay', currency: 'USD' });
				expect(await save({ currency: 'EUR' })).toMatchObject({
					status: 409,
					data: {
						currency: 'USD',
						problem: 'The expenses of this month are in USD. Enter your pay in USD too.'
					}
				});
				expect(await save({ currency: 'USD' })).toBe(RESULT);
			});

			test('is asked for, shown and stored in that one', async () => {
				expect(await open()).toMatchObject({ screen: 'pay', currency: 'USD' });
				expect(await go('split', { at: 'pay', pay: '2600', currency: 'USD' })).toMatchObject({
					screen: 'split',
					currency: 'USD'
				});
				expect(await save({ currency: 'USD' })).toBe(RESULT);
				expect(month).toMatchObject({ netSalary: 2600, currencyCode: 'USD' });
			});

			test.each(['pay', 'split'])(
				'asks again at the %s, when another currency was shown',
				async (at) => {
					expect(await save({ at })).toMatchObject({
						status: 409,
						data: {
							screen: 'pay',
							pay: '2,600',
							currency: 'USD',
							shares: { fun: '20' },
							wrong: 'pay',
							problem: 'The expenses of this month are in USD. Enter your pay in USD too.'
						}
					});
					expect(month).toMatchObject({ netSalary: 0, currencyCode: 'USD' });
				}
			);

			test('reads what was typed in the currency that was shown', async () => {
				expect(await save({ pay: '€2600' })).toMatchObject({ status: 409 });
			});
		});
	});

	describe('when it cannot be looked up', () => {
		test.each([new Error('down'), Response.json({}, { status: 500 })])(
			'nothing is written, and it says so',
			async (said) => {
				says['GET /v1/budget/snapshots'] = said;
				expect(await open()).toMatchObject({ screen: 'pay' });
				expect(made('PATCH /v1/onboarding')).toEqual([]);
				const problem = 'Could not check whether this month already has a budget. Try again.';
				expect(await go('split', { at: 'pay', pay: '2600', currency: 'EUR' })).toMatchObject({
					status: 502,
					data: { screen: 'pay', pay: '2600', problem }
				});
				expect(await save()).toMatchObject({
					status: 502,
					data: { screen: 'split', pay: '2,600', shares: { fun: '20' }, problem }
				});
				expect(made('POST /v1/budget/snapshots')).toEqual([]);
				expect(account.finished).toBe(false);
			}
		);
	});

	test.each<[unknown, string]>([
		[
			Response.json({}, { status: 400 }),
			'Could not save your budget. Check your splits and try again.'
		],
		[new Error('down'), 'Could not save your budget. Please try again.']
	])('a save that fails keeps what was typed', async (said, problem) => {
		says['POST /v1/budget/snapshots'] = said;
		expect(await save()).toMatchObject({
			status: 502,
			data: { screen: 'split', pay: '2,600', shares: { fundamentals: '50' }, problem }
		});
		expect(account.finished).toBe(false);
	});

	test('the step is stored on the way in, not at the split', async () => {
		await open();
		expect(account.step).toBe('budget');
		calls = [];
		expect(await open('?step=split')).toMatchObject({ screen: 'split' });
		expect(made('PATCH /v1/onboarding')).toEqual([]);
	});

	test('an end that could not be recorded is recorded by the last button, and said once', async () => {
		says['PATCH /v1/onboarding'] = new Error('down');
		await run(skip, '/onboarding/skip', { step: 'budget' });
		expect(await reported()).toEqual(['onboarding_completed', '{"via":"skip_budget"}']);
		expect(await leave()).toBe(TODAY);
		expect(account.finished).toBe(false);

		delete says['PATCH /v1/onboarding'];
		calls = [];
		expect(await leave()).toBe(TODAY);
		expect(account.finished).toBe(true);
		expect(await leave()).toBe(TODAY);
		expect(made('PATCH /v1/onboarding')).toHaveLength(1);
		expect(await reported()).toEqual([undefined, undefined]);
	});

	test('leaving it out ends onboarding, and it is said once', async () => {
		expect(await run(skip, '/onboarding/skip', { step: 'budget' })).toBe(DONE);
		expect(account.finished).toBe(true);
		expect(await reported()).toEqual(['onboarding_completed', '{"via":"skip_budget"}']);
		await leave();
		expect(await reported()).toEqual([undefined, undefined]);
	});
});

describe('the holdings', () => {
	const RESULT = `${DONE}?from=holdings`;
	const choose = (form: Form) => run(holdingsActions.default, IMPORT, form);
	const TYPED = { row_0_symbol: 'AAPL', row_0_shares: '1', row_0_buy_price: '10' };
	const type = (form: Form = TYPED) => run(typedActions.default, `${IMPORT}/manual`, form);
	const upload = (action: Handler = csvActions.commit, more: Record<string, string> = {}) => {
		const form = new FormData();
		for (const [key, value] of Object.entries(more)) form.set(key, value);
		form.set('provider', 'generic');
		form.set('file', new File(['symbol,shares\nAAPL,1'], 'a.csv', { type: 'text/csv' }));
		return run(action, `${IMPORT}/csv`, form);
	};
	const COMMIT = 'POST /v1/brokers/import/csv/commit';
	const BULK = 'POST /v1/stocks/bulk';
	const LIMIT = 'Abort.403: Upgrade required. feature=holdings plan=free limit=5 current=5';
	/** One more than there is room for, with a row left empty before it. */
	const typeTooMany = () => {
		says[BULK] = {
			created: 1,
			failed: 2,
			results: [
				{ index: 0, stock: {} },
				{ index: 1, error: LIMIT },
				{ index: 2, error: LIMIT }
			]
		};
		return type({
			row_count: '4',
			category: 'etf',
			buy_date: '2026-12-01',
			...TYPED,
			row_2_symbol: 'tsla',
			row_2_shares: '2',
			row_2_buy_price: '20',
			row_3_symbol: 'F',
			row_3_shares: '3',
			row_3_buy_price: '30'
		});
	};

	test('the page opens and is stored', async () => {
		expect(await run(openHoldings, IMPORT)).toBeUndefined();
		expect(account.step).toBe('import');
	});

	test.each([
		['csv', `${IMPORT}/csv`],
		['manual', `${IMPORT}/manual`]
	])('%s is a redirect', async (way, page) => {
		expect(await choose({ way })).toBe(page);
		expect(calls).toEqual([]);
	});

	test.each<Record<string, string>>([{}, { way: '' }, { way: 'bank' }])(
		'%j asks for a choice',
		async (form) => {
			const said = await choose(form);
			expect(said).toMatchObject({ status: 422, data: { problem: 'Choose one to go on.' } });
			expect(calls).toEqual([]);
		}
	);

	test('later ends onboarding, without figures, and it is said once', async () => {
		expect(await choose({ way: 'later' })).toBe(DONE);
		expect(account.finished).toBe(true);
		expect(await reported()).toEqual(['onboarding_completed', '{"via":"skip_import"}']);

		calls = [];
		expect(await leave()).toBe(TODAY);
		expect(calls).toEqual([]);
		expect(await reported()).toEqual([undefined, undefined]);
	});

	test.each<[string, () => Promise<unknown>]>([
		['typed in', () => type()],
		['from a file', () => upload()]
	])('a saved import ends onboarding at once: %s', async (_name, add) => {
		says[COMMIT] = { inserted: [{}], updated: [], errors: [] };
		await marks({ onboardingPendingNext: JOIN });
		expect(await add()).toBe(RESULT);
		// The tab is closed here.
		expect(account.finished).toBe(true);
		expect(await flag('onboardingComplete')).toBe(true);
		expect(await reported()).toEqual(['onboarding_completed', '{"via":"import"}']);

		calls = [];
		expect(await leave()).toBe(JOIN);
		expect(calls).toEqual([]);
		expect(await reported()).toEqual([undefined, undefined]);
	});

	test('an import that saved nothing ends nothing', async () => {
		says[COMMIT] = { inserted: [], updated: [], errors: [{ line: 2, message: 'bad' }] };
		expect(await upload()).not.toHaveProperty('next');
		says[BULK] = { created: 0, failed: 1, results: [{ index: 0, error: 'Abort.400: x' }] };
		const said = await type();
		expect(said).toMatchObject({
			vm: { added: false, rows: [{ symbol: 'AAPL' }] },
			refused: [{ symbols: 'AAPL', why: 'x' }]
		});
		expect(said).not.toHaveProperty('next');
		expect(account.finished).toBe(false);
	});

	test('some rows were saved: it says which were not, and leads to the result', async () => {
		says[COMMIT] = { inserted: [{}], updated: [], errors: [{ line: 3, message: 'bad' }] };
		expect(await upload()).toMatchObject({
			preview: { committed: true, errors: ['Line 3: bad'] },
			next: RESULT
		});
		expect(account.finished).toBe(true);

		// Another file on the same page still leads there.
		expect(await upload(csvActions.preview, { ended: '1' })).toMatchObject({ next: RESULT });
		says[COMMIT] = new Error('down');
		expect(await upload(csvActions.commit, { ended: '1' })).toMatchObject({ next: RESULT });
		says[COMMIT] = { inserted: [{}], updated: [], errors: [] };
		expect(await upload(csvActions.commit, { ended: '1' })).toBe(RESULT);
		expect(made('PATCH /v1/onboarding')).toHaveLength(1);
	});

	test('some of what was typed was refused: it says which and why, and keeps only those', async () => {
		const said = await typeTooMany();
		expect(said).toEqual({
			vm: {
				rows: [
					{ symbol: 'tsla', shares: '2', buyPrice: '20' },
					{ symbol: 'F', shares: '3', buyPrice: '30' }
				],
				buyDate: '2026-12-01',
				category: 'etf',
				error: '',
				added: true
			},
			refused: [{ symbols: 'TSLA, F', why: 'Your plan includes 5 holdings.' }],
			next: RESULT
		});
		expect(account.finished).toBe(true);
		expect(await reported()).toEqual(['onboarding_completed', '{"via":"import"}']);

		// The same page again: it still leads to the result.
		says[BULK] = { created: 0, failed: 1, results: [{ index: 0, error: LIMIT }] };
		expect(await type({ ...TYPED, ended: '1' })).toMatchObject({ next: RESULT });
		expect(await type({ row_0_symbol: 'F', ended: '1' })).toMatchObject({
			vm: { error: 'Row 1: enter a valid share amount.' },
			next: RESULT
		});
		expect(await type({ ...TYPED, ended: '1', action: 'add_row' })).toMatchObject({
			vm: { rows: [{}, {}] },
			next: RESULT
		});
		delete says[BULK];
		expect(await type({ ...TYPED, ended: '1' })).toBe(RESULT);
		expect(made('PATCH /v1/onboarding')).toHaveLength(1);
		expect(await reported()).toEqual([undefined, undefined]);
	});

	test.each([
		['Abort.400: Invalid stock symbol.', 'Invalid stock symbol.'],
		['The operation couldn’t be completed. (PostgresNIO.PSQLError error 1.)', ''],
		['Abort.403: Upgrade required. feature=holdings plan=free required=pro', '']
	])('why it was refused, when %j says it', async (error, why) => {
		says[BULK] = { created: 1, failed: 1, results: [{ index: 0, error }] };
		expect(await type()).toMatchObject({ refused: [{ symbols: 'AAPL', why }] });
	});

	test('holdings go to the default portfolio, where the result looks', async () => {
		says[COMMIT] = { inserted: [{}], updated: [], errors: [] };
		await type();
		await upload();
		await run(openResult, RESULT);
		expect(JSON.stringify(made(BULK)[0].body)).not.toContain('portfolioListId');
		for (const call of [COMMIT, 'GET /v1/stocks'])
			expect(made(call)[0].query).not.toContain('portfolioListId');
	});

	describe('for someone who finished long ago', () => {
		// The second one signed in elsewhere: only the server knows.
		test.each<[string, SessionData['flags']]>([
			['known here', { onboardingComplete: true }],
			['known by the server', {}]
		])('nothing changes: %s', async (_name, flags) => {
			account.finished = true;
			await marks(flags);
			expect(await run(openCSV, `${IMPORT}/csv`)).toMatchObject({ open: false });
			expect(await run(openTyped, `${IMPORT}/manual`)).toMatchObject({ open: false });

			await marks(flags);
			says[COMMIT] = { inserted: [{}], updated: [], errors: [] };
			expect(await upload()).toBe('/portfolio');
			expect(await type()).toBe('/settings/integrations?import=manual');
			says[COMMIT] = { inserted: [{}], updated: [], errors: [{ line: 3, message: 'bad' }] };
			expect(await upload()).not.toHaveProperty('next');
			const said = await typeTooMany();
			expect(said).toMatchObject({ vm: { rows: [{ symbol: 'tsla' }, { symbol: 'F' }] } });
			expect(said).not.toHaveProperty('next');

			expect(made('PATCH /v1/onboarding')).toEqual([]);
			expect(await reported()).toEqual([undefined, undefined]);
		});
	});

	test('in onboarding the two pages know it', async () => {
		account.step = 'import';
		expect(await run(openCSV, `${IMPORT}/csv`)).toMatchObject({ open: true });
		expect(await run(openTyped, `${IMPORT}/manual`)).toMatchObject({ open: true });
	});
});

describe('the result', () => {
	const show = (from = '') => run(openResult, DONE + (from && `?from=${from}`));
	const SUMMARY = 'GET /v1/portfolio/summary';
	const STOCKS = 'GET /v1/stocks';
	const stock = (symbol: string, buyPrice: number, currency?: string | null) => ({
		symbol,
		shares: 2,
		buyPrice,
		currency
	});
	/** The display currency is another one than that of any holding. */
	const summary = (currencies: [string, string][], more: object = {}) => ({
		baseCurrency: 'EUR',
		totalCost: 999,
		cashBalance: 0,
		allocation: currencies.map(([symbol, currency]) => ({ symbol, value: 120, currency })),
		...more
	});
	const USD: [string, string][] = [
		['AAPL', 'USD'],
		['MSFT', 'USD']
	];
	const counted = (count: number) => ({ kind: 'holdings', holdings: { count, paid: null } });

	beforeEach(() => {
		held = [stock('AAPL', 100.25), stock('MSFT', 200)];
		says[SUMMARY] = summary(USD);
	});

	test('of holdings is what was paid, in the currency of the holdings', async () => {
		expect(await show('holdings')).toMatchObject({
			kind: 'holdings',
			holdings: { count: 2, paid: { cost: 600.5, currency: 'USD' } }
		});
	});

	test('a currency stored with the holding comes first', async () => {
		held = [stock('AAPL', 100, 'CHF'), stock('MSFT', 200, 'CHF')];
		const paid = { cost: 600, currency: 'CHF' };
		expect(await show('holdings')).toMatchObject({ holdings: { paid } });
		says[SUMMARY] = new Error('down');
		expect(await show('holdings')).toMatchObject({ holdings: { paid } });
	});

	test.each<[string, () => void]>([
		['several currencies', () => (held[1].currency = 'EUR')],
		['a price that is missing', () => (held[1].buyPrice = 0)],
		['a currency that is not known', () => (says[SUMMARY] = summary([['AAPL', 'USD']]))],
		['two for one symbol', () => (says[SUMMARY] = summary([...USD, ['AAPL', 'EUR']]))],
		['pence', () => (held = [stock('VOD', 70, 'GBp'), stock('BP', 400, 'GBp')])],
		['pence and pounds', () => (held = [stock('VOD', 70, 'GBp'), stock('BP', 4, 'GBP')])],
		['pence under another name', () => (held = [stock('VOD', 70, 'GBX'), stock('BP', 4, 'GBX')])],
		['a summary that is not one', () => (says[SUMMARY] = {})],
		['a summary that is refused', () => (says[SUMMARY] = Response.json({}, { status: 500 }))],
		['no summary', () => (says[SUMMARY] = new Error('down'))]
	])('of holdings is how many there are, with %s', async (_name, change) => {
		change();
		expect(await show('holdings')).toMatchObject(counted(2));
	});

	test('cash says nothing about the currency of a holding', async () => {
		held = [stock('CASH', 70)];
		says[SUMMARY] = summary([['CASH', 'EUR']], { cashBalance: 120 });
		expect(await show('holdings')).toMatchObject(counted(1));
	});

	test('every page of the list counts', async () => {
		says[STOCKS] = (query: string) =>
			query.includes('cursor=two')
				? Response.json([stock('MSFT', 200)])
				: Response.json([stock('AAPL', 100)], { headers: { 'x-next-cursor': 'two' } });
		expect(await show('holdings')).toMatchObject({
			holdings: { count: 2, paid: { cost: 600, currency: 'USD' } }
		});
		// One limit for all of it.
		expect(new Set([...made(STOCKS), ...made(SUMMARY)].map(({ signal }) => signal)).size).toBe(1);
		expect(made(SUMMARY)[0].signal).toBeInstanceOf(AbortSignal);
	});

	test.each([new Error('down'), Response.json({}, { status: 500 }), { not: 'a list' }])(
		'of holdings that cannot be read only says that they are saved',
		async (said) => {
			says[STOCKS] = said;
			expect(await show('holdings')).toMatchObject({ kind: 'holdings', holdings: null });
		}
	);

	test('without a holding it is not about holdings, whatever there is in cash', async () => {
		held = [];
		says[SUMMARY] = summary([['CASH', 'EUR']], { cashBalance: 120 });
		expect(await show('holdings')).toMatchObject({ kind: '', holdings: null });
	});

	const budget = (targetShares: Record<string, number>, netSalary = 2600) => ({
		netSalary,
		targetShares,
		currencyCode: 'CHF'
	});

	test('of a budget is this month, as it is stored', async () => {
		month = budget({ fundamentals: 0.5, futureYou: 0.3, fun: 0.2 });
		expect(await show('budget')).toMatchObject({
			kind: 'budget',
			budget: {
				pay: 2600,
				currency: 'CHF',
				fundamentals: 1300,
				futureYou: 780,
				fun: 520,
				others: false
			}
		});
	});

	test('of a budget with parts of its own says that there are others', async () => {
		month = budget({ fundamentals: 0.5, fun: 0.2, travel: 0.3 });
		expect(await show('budget')).toMatchObject({ budget: { fun: 520, others: true } });
	});

	test.each<[string, Record<string, number>]>([
		['whole', { fundamentals: 0.8, futureYou: 0.2, fun: 0 }],
		['missing parts', { fundamentals: 0.6, futureYou: 0.4 }],
		['no parts', {}],
		['percentages', { fundamentals: 50, futureYou: 30, fun: 20 }],
		['other capitals', { Fundamentals: 0.5, futureyou: 0.25, FUN: 0.25 }]
	])('of a budget says the same as the expenses: %s', async (_name, targetShares) => {
		month = budget(targetShares);
		const { fundamentals, futureYou, fun, others } = (
			(await show('budget')) as { budget: Record<string, number> }
		).budget;
		expect([fundamentals, futureYou, fun]).toEqual(inExpenses());
		expect(others).toBe(false);
	});

	test('of a budget without a pay has no figures', async () => {
		month = budget({ travel: 1 }, 0);
		expect(await show('budget')).toMatchObject({ kind: 'budget', budget: null });
	});

	test('of a budget that is not there, or cannot be read, claims none', async () => {
		expect(await show('budget')).toMatchObject({ kind: '', budget: null });
		says['GET /v1/budget/snapshots'] = new Error('down');
		account.goal = 'track_portfolio';
		expect(await show('budget')).toMatchObject({
			kind: '',
			budget: null,
			next: ['goal', 'holding']
		});
	});

	test.each(['', 'goals', 'toString'])('from %j has no figures', async (from) => {
		expect(await show(from)).toMatchObject({ kind: '', holdings: null, budget: null });
		for (const call of [SUMMARY, STOCKS]) expect(made(call)).toEqual([]);
	});

	test('opening it finishes nothing and reports nothing', async () => {
		for (const from of ['', 'holdings', 'budget']) await show(from);
		expect(account.finished).toBe(false);
		expect(made('PATCH /v1/onboarding')).toEqual([]);
		expect(await reported()).toEqual([undefined, undefined]);
	});

	describe('what may come next', () => {
		test.each<[string, string, string[]]>([
			['budget', 'control_spending', ['goal', 'holding']],
			['holdings', 'build_wealth', ['goal', 'budget']],
			['holdings', 'track_portfolio', ['budget', 'goal']],
			['', 'control_spending', ['goal', 'holding']],
			['', 'build_wealth', ['goal', 'budget']],
			['', 'replace_spreadsheets', ['budget', 'goal']],
			['', '', ['budget', 'goal']]
		])('from %j, for %j', async (from, goal, next) => {
			account.goal = goal;
			if (from === 'budget') month = budget({ fun: 1 });
			expect(await show(from)).toMatchObject({ next });
		});
	});

	test.each([
		[undefined, false],
		[JOIN, true],
		['/onboarding/import', false],
		['/dashboard', false],
		['/dashboard?range=1y', false]
	])('with %j set aside', async (aside, waits) => {
		await marks({ onboardingPendingNext: aside });
		expect(await show()).toMatchObject({ waits });
		// Looking does not use it up.
		expect(await flag('onboardingPendingNext')).toBe(aside);
	});

	test.each(['/goals/setup', '/expenses', '/portfolio'])(
		'%s is followed, but the page set aside comes first',
		async (to) => {
			await marks({ onboardingPendingNext: JOIN });
			expect(await leave({ to })).toBe(JOIN);
			expect(account.finished).toBe(true);
			expect(await flag('onboardingPendingNext')).toBeUndefined();
			expect(await reported()).toEqual(['onboarding_completed', '{"via":"complete"}']);
			expect(await leave({ to })).toBe(to);
		}
	);

	test.each(['', '/settings', '/portfolio/x', '/portfolio?a=b', '//evil.example', '/expenses '])(
		'%j is not followed',
		async (to) => {
			await marks({ onboardingPendingNext: JOIN });
			expect(await leave({ to })).toBe(JOIN);
			expect(await leave({ to })).toBe(TODAY);
		}
	);
});
