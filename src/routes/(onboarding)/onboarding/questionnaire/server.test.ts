import { isActionFailure, isRedirect, type Cookies, type RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { KEY_POSTHOG_CAPTURE_PROPS } from '#lib/analytics/runtime.server.js';
import { translator } from '#lib/i18n/index.js';
import { OnboardingKey, resume } from '#lib/server/onboarding.js';
import { Session } from '#lib/server/session.js';
import { POST as skip } from '../skip/+server.js';
import { load as openPlans } from '../paywall/+page.server.js';
import { POST as goOnFree } from '../paywall/continue/+server.js';
import { actions, load } from './+page.server.js';

// The real session in a cookie jar and the real API client, over a backend that answers by hand.

// config() reads every key: undefined (the default) for all but this one.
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

const ROUTE = '/onboarding/questionnaire';
const OPTIONS = { secret: 'test-secret', secure: false, idleMinutes: 120 };

let jar: Map<string, string>;
const cookies = {
	get: (name: string) => jar.get(name),
	getAll: () => [...jar].map(([name, value]) => ({ name, value })),
	set: (name: string, value: string) => void jar.set(name, value),
	delete: (name: string) => void jar.delete(name)
} as unknown as Cookies;
const session = () => Session.load(cookies, OPTIONS);

interface Call {
	method: string;
	path: string;
	body: unknown;
	language: string | null;
	signal: AbortSignal | null | undefined;
}
let calls: Call[];
/** What the backend says, by "METHOD path". An Error is a backend that cannot be reached. */
let backend: Record<string, unknown>;

async function request(path: string, form?: Record<string, string | string[]>, language = 'en-US') {
	const body = new URLSearchParams();
	for (const [name, value] of Object.entries(form ?? {}))
		for (const one of [value].flat()) body.append(name, one);
	const url = new URL(path, 'http://x');
	return {
		url,
		request: new Request(url, {
			method: form ? 'POST' : 'GET',
			headers: { 'accept-language': language },
			body: form ? body : undefined
		}),
		locals: { session: await session(), locale: 'en', t: translator('en') },
		getClientAddress: () => '127.0.0.1'
	} as unknown as RequestEvent;
}

/** Where it sends the reader, or what it answers. */
async function answer(run: (event: never) => unknown, event: RequestEvent) {
	try {
		return await run(event as never);
	} catch (thrown) {
		if (isRedirect(thrown)) return thrown.location;
		throw thrown;
	}
}
const open = async (step: string, language?: string) =>
	answer(load, await request(`${ROUTE}?step=${step}`, undefined, language));
const post = async (step: string, form: Record<string, string | string[]> = {}) =>
	answer(actions.default, await request(`${ROUTE}?step=${step}`, form));
const sent = (method: string) =>
	calls.filter((call) => call.method === method && (call.body as object) !== undefined);
const answersSent = () => calls.filter(({ path }) => path === '/v1/onboarding/answers');
const currencySent = () =>
	sent('PATCH').filter(({ body }) => 'displayCurrency' in (body as object));
const flag = async (key: string) => (await session()).get(key);

const ABOUT = {
	pain_points: ['scattered_accounts', 'manual_tracking'],
	currency: 'EUR',
	stored_currency: ''
};

const profile = (effective: string, source: string) => ({
	userProfile: { effectiveDisplayCurrency: effective, displayCurrencySource: source }
});

beforeEach(async () => {
	jar = new Map();
	calls = [];
	backend = { 'GET /v1/users': profile('EUR', 'locale') };
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>((url, init) => {
			const { pathname: path } = new URL(url as URL);
			const method = init!.method!;
			calls.push({
				method,
				path,
				body: init!.body ? JSON.parse(init!.body as string) : undefined,
				language: new Headers(init!.headers).get('accept-language'),
				signal: init!.signal
			});
			const said = backend[`${method} ${path}`] ?? {};
			if (said instanceof Error) return Promise.reject(said);
			return Promise.resolve(said instanceof Promise ? said : Response.json(said)) as never;
		})
	);
	// What signing up with an email leaves behind.
	await (await session()).set(OnboardingKey.QuestionnaireRequired, true);
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('what do you want to do first', () => {
	test.each<Record<string, string>>([{}, { goal: '' }, { goal: 'get_rich' }])(
		'%j asks for a choice',
		async (form) => {
			const result = await post('goal', form);

			expect(isActionFailure(result)).toBe(true);
			expect(result).toMatchObject({ data: { problem: 'Choose one to go on.' } });
			// The page is drawn again at its own address, also without a choice from before.
			const event = await request(`${ROUTE}?step=goal`, form);
			expect(await answer(load, event)).toMatchObject({ screen: 'goal', goal: '' });
			expect(calls).toEqual([]);
		}
	);

	test('the choice is kept in the session and nothing is sent yet', async () => {
		expect(await post('goal', { goal: 'save_for_something' })).toBe(`${ROUTE}?step=about`);
		expect(calls).toEqual([]);

		// Back, a reload or a second tab.
		expect(await open('goal')).toMatchObject({ goal: 'save_for_something' });
		expect(await post('goal', { goal: 'build_wealth' })).toBe(`${ROUTE}?step=about`);
		expect(await open('goal')).toMatchObject({ goal: 'build_wealth' });
	});

	test('a page from before the screens were split starts with the goal', async () => {
		expect(await answer(actions.default, await request(ROUTE, { goal: 'build_wealth' }))).toBe(
			`${ROUTE}?step=goal`
		);
	});
});

describe('what gets in the way', () => {
	beforeEach(async () => {
		await post('goal', { goal: 'control_spending' });
	});

	test('the answers and the currency go out once, and the paywall is next', async () => {
		expect(await post('about', ABOUT)).toBe('/onboarding/paywall');

		expect(answersSent()).toMatchObject([
			{
				method: 'PUT',
				body: {
					goal: 'control_spending',
					painPoints: ['scattered_accounts', 'manual_tracking']
				}
			}
		]);
		expect(answersSent()[0].body).not.toHaveProperty('replace');
		expect(sent('PATCH')).toMatchObject([
			{ path: '/v1/onboarding', body: { displayCurrency: 'EUR' } }
		]);
		expect(await flag(OnboardingKey.Currency)).toBe('EUR');
		expect(await flag(OnboardingKey.QuestionnaireComplete)).toBe(true);
		expect(await flag(OnboardingKey.PaywallRequired)).toBe(true);

		// The same page in a second tab.
		calls = [];
		expect(await post('about', ABOUT)).toBe('/onboarding');
		expect(await post('goal', { goal: 'build_wealth' })).toBe('/onboarding');
		expect(calls).toEqual([]);
		expect(await flag(OnboardingKey.QuestionnaireGoal)).toBe('control_spending');
	});

	test('the event has the goal and the frictions, not the currency', async () => {
		await post('about', ABOUT);
		expect(JSON.parse((await flag(KEY_POSTHOG_CAPTURE_PROPS)) as string)).toEqual({
			goal: 'control_spending',
			pain_points: 'scattered_accounts,manual_tracking'
		});
	});

	test('none is an answer too, and what we do not know is dropped', async () => {
		expect(
			await post('about', { pain_points: ['taxes', 'budget_blindspots'], currency: 'XYZ' })
		).toBe('/onboarding/paywall');
		expect(answersSent()[0].body).toEqual({
			goal: 'control_spending',
			painPoints: ['budget_blindspots']
		});
		expect(currencySent()).toEqual([]);
		expect(await flag(OnboardingKey.Currency)).toBeUndefined();
	});

	test('both calls are on their way together, each with its limit', async () => {
		const limit = vi.spyOn(AbortSignal, 'timeout');
		const slow = Promise.withResolvers<Response>();
		backend['PUT /v1/onboarding/answers'] = slow.promise;
		backend['PATCH /v1/onboarding'] = slow.promise;
		const answering = post('about', ABOUT);

		await vi.waitFor(() => expect(calls).toHaveLength(2));
		expect(limit.mock.calls).toEqual([[3000], [3000]]);
		expect(calls.map(({ signal }) => signal)).toEqual(limit.mock.results.map(({ value }) => value));

		slow.reject(new DOMException('The operation timed out.', 'TimeoutError'));
		expect(await answering).toBe('/onboarding/paywall');
	});

	test('a backend that does not answer does not stop the reader', async () => {
		backend['PUT /v1/onboarding/answers'] = new TypeError('fetch failed');
		backend['PATCH /v1/onboarding'] = new TypeError('fetch failed');
		expect(await post('about', ABOUT)).toBe('/onboarding/paywall');
		expect(answersSent()).toHaveLength(1);
		expect(currencySent()).toHaveLength(1);
		expect(await flag(OnboardingKey.Currency)).toBe('EUR');
	});
});

test('without a goal there is nothing to go on with', async () => {
	expect(await open('about')).toBe(`${ROUTE}?step=goal`);
	// An answer without the goal would be the one the server keeps.
	expect(await post('about', ABOUT)).toBe(`${ROUTE}?step=goal`);
	expect(calls).toEqual([]);

	// One that an older page stored.
	await (await session()).set(OnboardingKey.QuestionnaireGoal, 'get_rich');
	expect(await open('about')).toBe(`${ROUTE}?step=goal`);
});

test('every screen records where the reader is', async () => {
	await post('goal', { goal: 'build_wealth' });
	for (const step of ['welcome', 'goal', 'about']) await open(step);
	expect(sent('PATCH').map(({ body }) => body)).toEqual(
		Array.from({ length: 3 }, () => ({ funnelStep: 'questionnaire' }))
	);
});

test('someone who has no questions open is sent on', async () => {
	await (await session()).remove(OnboardingKey.QuestionnaireRequired);
	backend['GET /v1/onboarding'] = { funnelStep: 'import' };
	expect(await open('goal')).toBe('/onboarding');
	expect(calls.map(({ method }) => method)).toEqual(['GET']);
});

describe('the currency that is filled in', () => {
	type Filled = { currency: string; storedCurrency: string; currencies: { value: string }[] };
	const filled = async (language?: string) => (await open('about', language)) as Filled;

	beforeEach(async () => {
		await post('goal', { goal: 'control_spending' });
	});

	test('comes from the server, which reads the region of the browser', async () => {
		backend['GET /v1/users'] = profile('USD', 'locale');
		const { currency, storedCurrency, currencies } = await filled('en-US,en;q=0.9');

		expect({ currency, storedCurrency }).toEqual({ currency: 'USD', storedCurrency: '' });
		expect(calls.find(({ path }) => path === '/v1/users')?.language).toBe('en-US,en;q=0.9');
		expect(currencies.map(({ value }) => value)).toEqual(
			expect.arrayContaining(['EUR', 'USD', 'GBP', 'CHF'])
		);
	});

	test('a choice from before is filled in, and sent only when it changes', async () => {
		backend['GET /v1/users'] = profile('CHF', 'user');
		const { currency, storedCurrency } = await filled();
		expect({ currency, storedCurrency }).toEqual({ currency: 'CHF', storedCurrency: 'CHF' });

		const before = new Map(jar);
		await post('about', { currency: 'CHF', stored_currency: storedCurrency });
		expect(currencySent()).toEqual([]);
		expect(await flag(OnboardingKey.Currency)).toBe('CHF');

		jar = before;
		await post('about', { currency: 'GBP', stored_currency: storedCurrency });
		expect(currencySent()).toMatchObject([{ body: { displayCurrency: 'GBP' } }]);
	});

	test.each([
		['en-US,en;q=0.9', 'USD'],
		['pt-PT,pt;q=0.9', 'EUR'],
		['de-CH', 'CHF'],
		['en', 'EUR'],
		['ar-EG', 'EUR'],
		['*', 'EUR'],
		['', 'EUR']
	])('without the profile, %j gives %s', async (language, expected) => {
		backend['GET /v1/users'] = new TypeError('fetch failed');
		expect(await filled(language)).toMatchObject({ currency: expected });
	});

	test('without the profile, a guess nobody touched does not replace a choice', async () => {
		backend['GET /v1/users'] = new TypeError('fetch failed');
		const { currency, storedCurrency } = await filled('en-US');

		const before = new Map(jar);
		await post('about', { currency, stored_currency: storedCurrency });
		expect(currencySent()).toEqual([]);
		expect(await flag(OnboardingKey.Currency)).toBe('USD');

		jar = before;
		await post('about', { currency: 'EUR', stored_currency: storedCurrency });
		expect(currencySent()).toMatchObject([{ body: { displayCurrency: 'EUR' } }]);
	});
});

describe('skip', () => {
	const skipQuestions = async () =>
		answer(skip, await request('/onboarding/skip', { step: 'questions' }));
	const freePlan = async () => answer(goOnFree, await request('/onboarding/paywall/continue', {}));

	test.each(['welcome', 'goal'])('on %s: Free or Pro, then finished and on Today', async (step) => {
		expect(await open(step)).toMatchObject({ screen: step });
		expect(await skipQuestions()).toBe('/onboarding/paywall');
		expect(await flag(OnboardingKey.QuestionnaireComplete)).toBe(true);
		expect(await flag(OnboardingKey.PaywallRequired)).toBe(true);
		expect(answersSent()).toEqual([]);
		// The questions are over.
		expect(await open('goal')).toBe('/onboarding');

		calls = [];
		expect(await freePlan()).toBe('/dashboard');
		expect(calls).toMatchObject([
			{ method: 'PATCH', path: '/v1/onboarding', body: { funnelCompleted: true } }
		]);
		expect(await flag(OnboardingKey.PaywallComplete)).toBe(true);
		expect(JSON.parse((await flag(KEY_POSTHOG_CAPTURE_PROPS)) as string)).toEqual({
			via: 'skip_questions'
		});
		expect(await resume(await request('/dashboard'))).toBeNull();
	});

	test('a page set aside at sign-in comes after it', async () => {
		await (await session()).set(OnboardingKey.PendingNext, '/groups/join/abc');
		await skipQuestions();
		expect(await freePlan()).toBe('/groups/join/abc');
	});

	test('answering after all brings the questions back', async () => {
		await post('goal', { goal: 'build_wealth' });
		await skipQuestions();

		// From a tab that still shows the goals.
		expect(await post('goal', { goal: 'control_spending' })).toBe(`${ROUTE}?step=about`);
		expect(await open('about')).toMatchObject({ screen: 'about' });
		expect(await post('about', ABOUT)).toBe('/onboarding/paywall');
		expect(answersSent()).toMatchObject([{ body: { goal: 'control_spending' } }]);

		expect(await freePlan()).toBe('/onboarding/budget');
		expect(await flag(OnboardingKey.Complete)).toBeUndefined();
	});

	test.each<[string, string, Record<string, string | string[]>]>([
		['no goal', 'goal', {}],
		['a goal we do not have', 'goal', { goal: 'get_rich' }],
		['the first screen', 'welcome', { goal: 'build_wealth' }],
		['the last screen without a goal', 'about', ABOUT]
	])('%s is not an answer: it stays skipped', async (_name, step, form) => {
		await skipQuestions();
		const result = await post(step, form);
		expect(isActionFailure(result) ? result.data : result).toEqual(
			step === 'goal' ? { problem: 'Choose one to go on.' } : `${ROUTE}?step=goal`
		);

		expect(await open('goal')).toBe('/onboarding');
		expect(answersSent()).toEqual([]);
		expect(await freePlan()).toBe('/dashboard');
	});

	describe('with Free or Pro passed in another tab', () => {
		const plans = async () => answer(openPlans, await request('/onboarding/paywall'));

		test('a late answer changes nothing once onboarding is over', async () => {
			await skipQuestions();
			await freePlan();
			calls = [];
			expect(await post('goal', { goal: 'build_wealth' })).toBe('/onboarding');
			expect(await post('about', ABOUT)).toBe('/onboarding');
			expect(await plans()).toBe('/onboarding');
			expect(calls).toEqual([]);
			expect(await flag(OnboardingKey.Complete)).toBe(true);
		});

		test('the rest of the answers does not bring it back', async () => {
			await skipQuestions();
			await post('goal', { goal: 'build_wealth' });
			await freePlan();
			expect(await open('about')).toMatchObject({ screen: 'about' });
			await post('about', ABOUT);
			expect(answersSent()).toHaveLength(1);
			expect(await plans()).toBe('/onboarding');
		});

		test('skipping again is the end', async () => {
			await skipQuestions();
			await post('goal', { goal: 'build_wealth' });
			await freePlan();
			expect(await skipQuestions()).toBe('/dashboard');
			expect(await flag(OnboardingKey.Complete)).toBe(true);
		});
	});

	test('from an old tab it does not undo the answers', async () => {
		await post('goal', { goal: 'control_spending' });
		await post('about', ABOUT);
		expect(await skipQuestions()).toBe('/onboarding/paywall');
		expect(await freePlan()).toBe('/onboarding/budget');
		expect(await flag(OnboardingKey.Complete)).toBeUndefined();
	});
});
