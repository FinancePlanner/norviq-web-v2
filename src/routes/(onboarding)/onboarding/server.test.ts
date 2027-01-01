import { isHttpError, isRedirect, type Cookies, type RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { passkeyFinish } from '#lib/features/auth-onboarding/passkey.server.js';
import { mfaVerify } from '#lib/features/auth-onboarding/mfa.server.js';
import { safeNextPath } from '#lib/server/onboarding.js';
import { Session, type SessionData } from '#lib/server/session.js';
import { handle } from '../../../hooks.server.js';
import { actions as login } from '../../(guest)/login/+page.server.js';
import { actions as signup } from '../../(guest)/signup/+page.server.js';
import { load as landing } from '../../(public)/+page.server.js';
import { load as callback } from '../../auth/oauth/[provider]/callback/+page.server.js';
import { load as consent } from '../oauth/consent/+page.server.js';
import { load as start } from './+page.server.js';
import { load as budget } from './budget/+page.server.js';
import { POST as complete } from './complete/+server.js';
import { load as done } from './done/+page.server.js';
import { actions as choose, load as holdings } from './import/+page.server.js';
import { actions as typed } from './import/manual/+page.server.js';
import { load as plans } from './paywall/+page.server.js';
import { POST as choosePlan } from './paywall/continue/+server.js';
import { actions as answers, load as questions } from './questionnaire/+page.server.js';
import { POST as skip } from './skip/+server.js';

// The real hook, pages and session, walked as a browser does, over a backend that remembers.

vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://backend.test', SESSION_SECRET: 'test-secret' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

const START = '/onboarding';
const QUESTIONS = '/onboarding/questionnaire';
const PLANS = '/onboarding/paywall';
const IMPORT = '/onboarding/import';
const BUDGET = '/onboarding/budget';
const DONE = '/onboarding/done';
const GOALS = '/goals/setup';
const TODAY = '/dashboard';
const JOIN = '/groups/join/abc';

// Typed loosely: each handler wants the event of its own route.
type Handler = (event: never) => unknown;
const app = () => 'page';
const ROUTES: Record<string, { id: string; get?: Handler; post?: Handler }> = {
	'/': { id: '/(public)', get: landing },
	'/login': { id: '/(guest)/login', get: () => 'page', post: login.default },
	'/signup': { id: '/(guest)/signup', post: signup.default },
	'/login/mfa': { id: '/(guest)/mfa/verify', post: mfaVerify },
	'/login/passkey': { id: '/(guest)/auth/passkey/finish', post: passkeyFinish },
	'/auth/oauth/google/callback': { id: '/auth/oauth/[provider]/callback', get: callback },
	'/oauth/consent': { id: '/(onboarding)/oauth/consent', get: consent },
	[START]: { id: '/(onboarding)/onboarding', get: start },
	[QUESTIONS]: {
		id: '/(onboarding)/onboarding/questionnaire',
		get: questions,
		post: answers.default
	},
	[PLANS]: { id: '/(onboarding)/onboarding/paywall', get: plans },
	[`${PLANS}/continue`]: { id: '/(onboarding)/onboarding/paywall/continue', post: choosePlan },
	[IMPORT]: { id: '/(onboarding)/onboarding/import', get: holdings, post: choose.default },
	[`${IMPORT}/manual`]: { id: '/(onboarding)/onboarding/import/manual', post: typed.default },
	[BUDGET]: { id: '/(onboarding)/onboarding/budget', get: budget },
	[DONE]: { id: '/(onboarding)/onboarding/done', get: done },
	'/onboarding/skip': { id: '/(onboarding)/onboarding/skip', post: skip },
	'/onboarding/complete': { id: '/(onboarding)/onboarding/complete', post: complete },
	[TODAY]: { id: '/(app)/dashboard', get: app },
	[GOALS]: { id: '/(app)/goals/setup', get: app },
	[JOIN]: { id: '/(app)/groups/join/[code]', get: app }
};

type Step = 'questionnaire' | 'paywall' | 'welcome' | 'import' | 'budget' | 'done' | null;
type Stored = { goal?: string; painPoints?: string[] };
/** The account, as the API has it. */
let account: { step: Step; finished: boolean; answers: Stored | null };
/** "METHOD path" that answers 500. */
let broken: Set<string>;
/** "METHOD path" that the API does not have. */
let missing: Set<string>;
let calls: string[];
/** What was written, in the order the API took it. */
let writes: unknown[];
let jar: Map<string, string>;

const PROGRESS = 'GET /v1/onboarding';
const ANSWERS = 'GET /v1/onboarding/answers';
const WRITE = 'PATCH /v1/onboarding';

const TOKENS = {
	token: 'access',
	refreshToken: 'refresh',
	expiresIn: 900,
	refreshExpiresIn: 86400,
	userId: 'u1',
	username: 'ana',
	email: 'ana@example.com'
};

function respond(call: string, body: unknown): unknown {
	switch (call) {
		case PROGRESS:
			return {
				funnelStep: account.step,
				funnelCompletedAt: account.finished ? '2027-01-01T00:00:00Z' : null
			};
		case ANSWERS:
			return account.answers
				? { painPoints: [], ...account.answers, updatedAt: '2027-01-01T00:00:00Z' }
				: { painPoints: [], holdingsPreference: [], spendingPreference: [] };
		case WRITE: {
			const patch = body as { funnelStep?: Step; funnelCompleted?: boolean };
			writes.push(patch);
			if (patch.funnelStep) account.step = patch.funnelStep;
			if (patch.funnelCompleted) account.finished = true;
			return {};
		}
		case 'PUT /v1/onboarding/answers':
			writes.push(body);
			account.answers ??= body as Stored;
			return account.answers;
		case 'POST /v1/auth/login':
		case 'POST /v1/auth/oauth/google/exchange':
			return { status: 'authenticated', auth: TOKENS };
		case 'POST /v1/auth/mfa/verify':
		case 'POST /v1/auth/webauthn/login/verify':
			return TOKENS;
		case 'POST /v1/stocks/bulk':
			return { created: 1, failed: 0, results: [] };
		default:
			return {};
	}
}

beforeEach(() => {
	account = { step: null, finished: false, answers: null };
	broken = new Set();
	missing = new Set();
	calls = [];
	writes = [];
	jar = new Map();
	for (const level of ['warn', 'error'] as const)
		vi.spyOn(console, level).mockImplementation(() => {});
	vi.stubGlobal('fetch', (input: URL | Request, init?: RequestInit) => {
		const whole = input instanceof Request ? input : undefined;
		const { pathname } = new URL(whole?.url ?? (input as URL));
		const call = `${whole?.method ?? init!.method} ${pathname}`;
		calls.push(call);
		if (missing.has(call)) return Promise.resolve(Response.json({}, { status: 404 }));
		if (broken.has(call)) return Promise.resolve(Response.json({}, { status: 500 }));
		const body = init?.body ? JSON.parse(init.body as string) : undefined;
		return Promise.resolve(Response.json(respond(call, body)));
	});
});
afterEach(() => {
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

async function signedIn(flags: SessionData['flags'] = {}, expiresIn = 900) {
	jar.clear();
	const s = await session();
	s.data.flags = { ...flags };
	await s.saveAuth({ ...TOKENS, expiresIn });
}

/** One request: where it sends the reader, or null when it answers itself. */
async function request(address: string, form?: Record<string, string>, json?: unknown) {
	const url = new URL(address, 'https://norviq.test');
	const route = ROUTES[url.pathname];
	if (!route) throw new Error(`no route for ${address}`);
	const posted = form !== undefined || json !== undefined;
	const event = {
		cookies,
		url,
		request: new Request(url, {
			method: posted ? 'POST' : 'GET',
			body: form ? new URLSearchParams(form) : json ? JSON.stringify(json) : undefined
		}),
		getClientAddress: () => '192.0.2.1',
		route: { id: route.id },
		params: { provider: 'google' },
		setHeaders: () => undefined,
		locals: {}
	} as unknown as RequestEvent;
	let data: unknown;
	try {
		await handle({
			event,
			resolve: async () => {
				data = await (posted ? route.post! : route.get!)(event as never);
				return data instanceof Response ? data : new Response('page');
			}
		});
	} catch (thrown) {
		if (isRedirect(thrown)) return { to: thrown.location, data };
		if (isHttpError(thrown)) return { to: null, data, status: thrown.status };
		throw thrown;
	}
	return { to: null, data };
}

/** Follows the redirects: every address on the way, the last one is the page. */
async function walk(address: string | null) {
	const path: string[] = [];
	let status: number | undefined;
	while (address) {
		path.push(address);
		if (path.length > 6) break;
		const answer = await request(address);
		({ status } = answer);
		address = answer.to;
	}
	return { path, page: path.at(-1)!, status };
}
const pageAt = async (address: string) => (await walk(address)).page;
/** Sends a form and follows. */
const send = async (address: string, form: Record<string, string> = {}) =>
	(await walk((await request(address, form)).to)).page;
const flag = async (key: string) => (await session()).get(key);

const answer = async (goal: string) => {
	await send(`${QUESTIONS}?step=goal`, { goal });
	return send(`${QUESTIONS}?step=about`);
};

const SESSIONS: Record<string, SessionData['flags']> = {
	'does not know yet': {},
	'has the questions open': { onboardingQuestionnaireRequired: true },
	'is done with the questions': {
		onboardingQuestionnaireRequired: false,
		onboardingQuestionnaireComplete: true,
		onboardingPaywallRequired: true,
		onboardingPaywallComplete: false
	},
	'skipped the questions': {
		onboardingQuestionnaireRequired: false,
		onboardingQuestionnaireComplete: true,
		onboardingQuestionnaireSkipped: true,
		onboardingPaywallRequired: true,
		onboardingPaywallComplete: false
	},
	'is past Free or Pro': {
		onboardingQuestionnaireRequired: false,
		onboardingQuestionnaireComplete: true,
		onboardingPaywallRequired: false,
		onboardingPaywallComplete: true
	},
	'was only asked about Free or Pro': {
		onboardingPaywallRequired: false,
		onboardingPaywallComplete: true
	}
};

describe('where the gate sends someone this browser does not know yet', () => {
	beforeEach(() => signedIn());

	test.each<[string, Step, Stored | null, string]>([
		['no step', null, null, QUESTIONS],
		['the questions', 'questionnaire', null, QUESTIONS],
		['the old welcome, without answers', 'welcome', null, QUESTIONS],
		['the old welcome, saving', 'welcome', { goal: 'save_for_something' }, GOALS],
		['the old welcome, spending', 'welcome', { goal: 'control_spending' }, BUDGET],
		['the old welcome, investing', 'welcome', { goal: 'track_portfolio' }, IMPORT],
		['the old welcome, a goal of the phone', 'welcome', { goal: 'planLongTerm' }, IMPORT],
		['the old welcome, spending on the phone', 'welcome', { goal: 'saveSpendSmarter' }, BUDGET],
		['the old welcome, saving on the phone', 'welcome', { goal: 'saveForSomething' }, GOALS],
		['the old welcome, answers without a goal', 'welcome', { painPoints: ['x'] }, IMPORT],
		['Free or Pro', 'paywall', null, PLANS],
		['the holdings', 'import', null, IMPORT],
		['the budget', 'budget', null, BUDGET],
		['the last page', 'done', null, DONE]
	])('%s', async (_name, step, stored, expected) => {
		account = { step, finished: false, answers: stored };
		expect(await pageAt(TODAY)).toBe(expected);
		// The answers are asked for only when the step does not say enough, and once. The last page
		// needs the goal for what it offers.
		const asks = step === 'welcome' || step === 'done';
		expect(calls.filter((call) => call === ANSWERS)).toHaveLength(asks ? 1 : 0);
		expect(writes).not.toContainEqual({ funnelStep: 'welcome' });

		calls = [];
		await pageAt(TODAY);
		expect(calls.includes(ANSWERS)).toBe(step === 'done');
	});

	test('the old welcome and the answers cannot be read: the questions, and nothing is lost', async () => {
		account = { step: 'welcome', finished: false, answers: { goal: 'control_spending' } };
		broken.add(ANSWERS);
		expect(await pageAt(TODAY)).toBe(QUESTIONS);

		broken.clear();
		expect(await answer('track_portfolio')).toBe(PLANS);
		expect(account.answers).toEqual({ goal: 'control_spending' });
	});

	test('finished: in, with one question to the server and then none', async () => {
		account = { step: 'welcome', finished: true, answers: null };
		expect(await walk(TODAY)).toMatchObject({ path: [TODAY] });
		expect(calls).toEqual([PROGRESS]);
		await walk(TODAY);
		await walk('/');
		expect(calls).toEqual([PROGRESS]);
	});
});

describe('/onboarding is only a way through', () => {
	test.each<[string, Step, string]>([
		['has the questions open', null, QUESTIONS],
		['is done with the questions', 'questionnaire', PLANS],
		['skipped the questions', 'questionnaire', PLANS],
		['is past Free or Pro', 'paywall', BUDGET],
		// Writes that failed: the session is ahead.
		['is done with the questions', 'welcome', PLANS],
		['is past Free or Pro', null, BUDGET],
		['is past Free or Pro', 'questionnaire', BUDGET],
		['is past Free or Pro', 'welcome', BUDGET]
	])('a session that %s, with the server at %s', async (marks, step, expected) => {
		await signedIn({ ...SESSIONS[marks], onboardingQuestionnaireGoal: 'control_spending' });
		account.step = step;
		expect(await walk(START)).toMatchObject({ path: [START, expected] });
		expect(calls).not.toContain(ANSWERS);
		expect(writes).not.toContainEqual({ funnelStep: 'welcome' });
	});

	test('on another device the goal comes from the server', async () => {
		await signedIn(SESSIONS['was only asked about Free or Pro']);
		account = { step: 'paywall', finished: false, answers: { goal: 'control_spending' } };
		expect(await pageAt(START)).toBe(BUDGET);
	});

	test.each<[string, string]>([
		['does not know yet', QUESTIONS],
		['is done with the questions', PLANS],
		['is past Free or Pro', BUDGET]
	])('a skip of another step finishes nothing: a session that %s', async (marks, page) => {
		for (const step of ['all', 'paywall']) {
			await signedIn({ ...SESSIONS[marks], onboardingQuestionnaireGoal: 'control_spending' });
			expect(await send('/onboarding/skip', { step })).toBe(page);
			expect(account.finished).toBe(false);
		}
	});

	test.each<[Step, string]>([
		['import', IMPORT],
		['budget', BUDGET],
		['done', DONE]
	])('someone who went on to %s on the phone does not start again', async (step, page) => {
		for (const marks of ['has the questions open', 'is done with the questions']) {
			account.step = step;
			await signedIn(SESSIONS[marks]);
			expect(await pageAt(TODAY)).toBe(page);
			expect(account.step).toBe(step);
			// Neither are they shown from here on.
			expect(await pageAt(PLANS)).toBe(page);
			expect(await pageAt(QUESTIONS)).toBe(page);
		}
	});

	test('a mark that was left behind shows nothing to someone who is finished', async () => {
		account.finished = true;
		for (const marks of ['has the questions open', 'is done with the questions'])
			for (const address of [QUESTIONS, PLANS, IMPORT, START]) {
				await signedIn({ ...SESSIONS[marks], onboardingComplete: true });
				expect(await pageAt(address)).toBe(TODAY);
			}
		expect(writes).toEqual([]);
	});

	test('someone who is finished goes to the page that was set aside', async () => {
		await signedIn({ onboardingComplete: true, onboardingPendingNext: JOIN });
		expect(await pageAt(START)).toBe(JOIN);
		expect(await pageAt(START)).toBe(TODAY);
	});

	test.each([
		['its page', '', GOALS],
		['the page that was set aside', JOIN, JOIN],
		['its page, not Today', TODAY, GOALS],
		['its page, not Today with a query', TODAY + '?range=1y', GOALS]
	])('a goal to save for: finished first, then %s', async (_name, aside, page) => {
		await signedIn({
			...SESSIONS['is past Free or Pro'],
			onboardingQuestionnaireGoal: 'save_for_something',
			...(aside && { onboardingPendingNext: aside })
		});
		account.step = 'paywall';
		expect(await walk(START)).toMatchObject({ path: [START, page] });
		expect(account.finished).toBe(true);
		expect(await flag('onboardingPendingNext')).toBeUndefined();
		expect(await flag('posthogCaptureEvent')).toBe('onboarding_completed');
		expect(await flag('posthogCaptureProps')).toBe('{"via":"goals"}');
	});

	test('where someone stands cannot be read: it says so, and the next try works', async () => {
		await signedIn();
		account.step = 'budget';
		broken.add(PROGRESS);
		expect(await walk(TODAY)).toMatchObject({ path: [TODAY, START], status: 503 });
		expect(writes).toEqual([]);

		broken.clear();
		expect(await pageAt(TODAY)).toBe(BUDGET);
	});
});

describe('redirects always end on the right page', () => {
	type State = Step | 'finished' | 'missing' | 'unreadable';
	interface Case {
		step: State;
		marks: string;
		stored: Stored | null | 'unreadable';
		goal: string;
		canWrite: boolean;
		/** Whether the session can be saved. */
		kept: boolean;
		aside: string;
	}
	const ANSWERED: Case['stored'][] = [
		{ goal: 'save_for_something' },
		{ goal: 'control_spending' },
		{ painPoints: ['manual_tracking'] },
		null,
		'unreadable'
	];
	const ASIDE = ['', START, BUDGET, PLANS, JOIN];
	const PRESSED: Record<string, [string, Record<string, string>]> = {
		'go on free': [`${PLANS}/continue`, {}],
		skip: ['/onboarding/skip', { step: 'questions' }],
		'go to Today': ['/onboarding/complete', {}],
		'set a goal': ['/onboarding/complete', { to: GOALS }]
	};
	const LOGIN = `/login?next=${GOALS}`;
	const ABOUT = `${QUESTIONS}?step=about`;
	const ENTRIES = ['/', LOGIN, TODAY, GOALS, START, QUESTIONS, ABOUT, PLANS, IMPORT, BUDGET, DONE];
	const UNAVAILABLE = '503';

	/** What a session without the questions is after Free or Pro. */
	const LATER: Record<string, string> = {
		'does not know yet': 'was only asked about Free or Pro',
		'was only asked about Free or Pro': 'was only asked about Free or Pro',
		'is past Free or Pro': 'is past Free or Pro'
	};

	/** Written from the rules, not from the code. */
	function destination(c: Case, entry: string): string {
		const { step, marks, kept, canWrite } = c;
		const finished = step === 'finished' || step === 'missing';
		/** A page set aside comes before any other. */
		const afterwards = (page: string) => (c.aside === JOIN ? JOIN : page);
		const home = afterwards(TODAY);
		const stored = c.stored === 'unreadable' ? null : c.stored;
		const open = marks === 'has the questions open';
		const plansNext = marks === 'is done with the questions' || marks === 'skipped the questions';
		const past = marks === 'is past Free or Pro' || marks === 'was only asked about Free or Pro';
		const questionsUnknown = !open && !plansNext && marks !== 'is past Free or Pro';

		const firstStep = (goal?: string) => {
			if (goal === 'save_for_something') return canWrite || kept ? afterwards(GOALS) : DONE;
			return goal === 'control_spending' ? BUDGET : IMPORT;
		};
		/** Of someone who is not finished. */
		const place = () => {
			if (step === 'import' || step === 'budget' || step === 'done') return `/onboarding/${step}`;
			if (open) return QUESTIONS;
			if (plansNext) return PLANS;
			if (step === 'unreadable' && !(past && kept)) return UNAVAILABLE;
			if (questionsUnknown && (step === null || step === 'questionnaire')) return QUESTIONS;
			if (questionsUnknown && step === 'welcome')
				return stored ? firstStep(stored.goal) : QUESTIONS;
			if (step === 'paywall' && !past) return PLANS;
			return firstStep(c.goal || stored?.goal);
		};
		const inApp = (page: string) => (finished ? page : place());
		/** After onboarding was finished, as far as it could be written down. */
		const afterFinish = (page: string) =>
			kept || (canWrite && step !== 'unreadable') ? page : inApp(page);

		switch (entry) {
			case '/':
			case TODAY:
				return inApp(TODAY);
			case LOGIN:
				// This page is set aside now, in place of the other.
				return destination(kept ? { ...c, aside: '' } : c, GOALS);
			case GOALS:
				return inApp(GOALS);
			case DONE:
				return DONE;
			case START:
				return inApp(home);
			// An open mark winning on a page opened directly is accepted here, not a rule.
			case QUESTIONS:
			case ABOUT:
				return open ? QUESTIONS : inApp(home);
			case PLANS:
				if (open) return QUESTIONS;
				return plansNext ? PLANS : inApp(home);
			case IMPORT:
			case BUDGET:
				if (finished) return home;
				return [QUESTIONS, PLANS].find((page) => page === place()) ?? entry;
			case 'skip':
				if (open) return kept ? PLANS : QUESTIONS;
				return destination(c, PLANS);
			case 'go to Today':
				return afterFinish(home);
			case 'set a goal':
				return afterFinish(afterwards(GOALS));
			default: {
				if (open) return QUESTIONS;
				if (marks === 'skipped the questions') return afterFinish(home);
				const page = firstStep(c.goal || stored?.goal);
				if (page === afterwards(GOALS)) return afterFinish(page);
				if (page === DONE || !kept) return destination(c, page);
				return destination({ ...c, marks: plansNext ? 'is past Free or Pro' : LATER[marks] }, page);
			}
		}
	}
	function* cases(step: State): Generator<Case> {
		for (const marks of Object.keys(SESSIONS))
			for (const stored of ANSWERED)
				for (const [goal, asides] of [
					['', ASIDE],
					['save_for_something', ['']]
				] as const)
					for (const canWrite of [true, false])
						for (const kept of [true, false])
							for (const aside of asides)
								yield { step, marks, stored, goal, canWrite, kept, aside };
	}

	test.each<[State]>([
		[null],
		['questionnaire'],
		['paywall'],
		['welcome'],
		['import'],
		['budget'],
		['done'],
		['finished'],
		['missing'],
		['unreadable']
	])(
		'server at %s',
		async (step) => {
			const lost: string[] = [];
			for (const c of cases(step))
				for (const entry of [...ENTRIES, ...Object.keys(PRESSED)]) {
					const noStep = step === 'finished' || step === 'missing' || step === 'unreadable';
					account = {
						step: noStep ? 'paywall' : step,
						finished: step === 'finished',
						answers: c.stored === 'unreadable' ? null : c.stored
					};
					missing = new Set(step === 'missing' ? [PROGRESS] : []);
					broken = new Set(['POST /v1/auth/refresh']);
					if (step === 'unreadable') broken.add(PROGRESS);
					if (c.stored === 'unreadable') broken.add(ANSWERS);
					if (!c.canWrite) broken.add(WRITE);
					await signedIn(
						{
							...SESSIONS[c.marks],
							...(c.goal && { onboardingQuestionnaireGoal: c.goal }),
							...(c.aside && { onboardingPendingNext: c.aside })
						},
						// 30: the token is due and the refresh fails, so the session is not saved.
						c.kept ? 900 : 30
					);
					const { path, page, status } = await walk(
						entry in PRESSED ? (await request(...PRESSED[entry])).to : entry
					);
					const end = status ? String(status) : page.split('?')[0];
					if (path.length > 4 || end !== destination(c, entry))
						lost.push(
							`${entry}: ${path.join(' > ')} ${end}, not ${destination(c, entry)}, ${JSON.stringify(c)}`
						);
				}
			expect(lost).toEqual([]);
		},
		60_000
	);
});

describe('signing in', () => {
	const google = () => walk('/auth/oauth/google/callback?code=c&state=s').then(({ page }) => page);
	const ONE_ID = '5b0d6f6e-9d6d-4f0e-8c3f-6f1f5e0c9a11';
	const oauthFlow = {
		oauthFlowId: ONE_ID,
		oauthProvider: 'google',
		oauthRedirectURI: 'http://localhost/auth/oauth/google/callback',
		oauthIntent: 'login'
	};
	const before = async (flags: SessionData['flags'], mfa?: SessionData['mfa']) => {
		const s = await session();
		s.data.flags = { ...flags };
		s.data.mfa = mfa;
		await s.save();
	};

	test('a new Google account: the questions, Free or Pro once, then its first step', async () => {
		await before(oauthFlow);
		expect(await google()).toBe(QUESTIONS);
		expect(await answer('control_spending')).toBe(PLANS);
		expect(await send(`${PLANS}/continue`)).toBe(BUDGET);
		for (const address of [TODAY, START, PLANS, QUESTIONS])
			expect(await pageAt(address)).toBe(BUDGET);

		// A day later, somewhere else.
		jar.clear();
		await before(oauthFlow);
		expect(await google()).toBe(BUDGET);
	});

	test.each<[string, () => Promise<string>]>([
		['Google or Apple', google],
		[
			'a passkey',
			async () => {
				const { data } = await request('/login/passkey', undefined, { id: 'k' });
				const { redirect } = await (data as Response).json<{ redirect: string }>();
				return pageAt(redirect);
			}
		],
		['a second factor', () => send('/login/mfa', { code: '123456' })],
		['a password', () => send('/login', { email: 'ana@example.com', password: 'secret' })]
	])('with %s a new account gets the questions', async (_name, enter) => {
		await before(
			{ ...oauthFlow, onboardingPendingNext: JOIN },
			{ challengeId: ONE_ID, maskedDestination: 'a***', resendAvailableIn: 30 }
		);
		expect(await enter()).toBe(QUESTIONS);
		expect(await flag('onboardingPendingNext')).toBe(JOIN);
	});

	test('a new account with an email takes nothing over from another one', async () => {
		await before({
			...SESSIONS['is past Free or Pro'],
			onboardingQuestionnaireGoal: 'build_wealth',
			onboardingComplete: true
		});
		const form = {
			username: 'rita',
			email: 'rita@example.com',
			password: 'Secret-123',
			confirmPassword: 'Secret-123',
			dateOfBirth: '1990-01-01',
			next: JOIN
		};
		const { to } = await request('/signup', form);
		expect(to).toBe('/login?next=%2Fgroups%2Fjoin%2Fabc&registered=1');
		expect(await send('/login', { ...form, next: '' })).toBe(QUESTIONS);
	});

	test('a finished account goes where it wanted to', async () => {
		account.finished = true;
		const form = { email: 'ana@example.com', password: 'secret', next: JOIN };
		expect(await send('/login', form)).toBe(JOIN);
	});

	const password = { email: 'ana@example.com', password: 'secret' };

	test.each([
		START,
		`${START}?a=b`,
		DONE,
		BUDGET,
		PLANS,
		`${IMPORT}/csv`,
		'/x/../onboarding/done',
		// The router reads these as onboarding pages too, and one that cannot be read is not kept.
		'/%6Fnboarding',
		'/%6Fnboarding/%'
	])('%s is not a page to come back to after onboarding', async (next) => {
		expect(await send('/login', { ...password, next })).toBe(QUESTIONS);
		expect(await flag('onboardingPendingNext')).toBeUndefined();
		expect(await send('/onboarding/complete')).toBe(TODAY);

		// A session from before.
		account.finished = false;
		await signedIn({ onboardingPendingNext: next });
		expect(await send('/onboarding/complete')).toBe(TODAY);
	});

	test.each([`${IMPORT}/csv?provider=generic`, `${IMPORT}/manual`, '/onboardings'])(
		'%s is where a finished account goes',
		async (next) => {
			account.finished = true;
			expect((await request('/login', { ...password, next })).to).toBe(next);
		}
	);

	test.each(['/\t/evil.example', '/a\nb', '/a\u0000', '/a\u007f', '//evil.example', '/\\evil'])(
		'%j is not followed',
		async (next) => {
			expect(safeNextPath(next)).toBe('');
			account.finished = true;
			expect((await request('/login', { ...password, next })).to).toBe(TODAY);
		}
	);

	test('a page set aside waits until the questions are over', async () => {
		const form = { email: 'ana@example.com', password: 'secret', next: JOIN };
		expect(await send('/login', form)).toBe(QUESTIONS);
		expect(await send('/onboarding/skip', { step: 'questions' })).toBe(PLANS);
		expect(await send(`${PLANS}/continue`)).toBe(JOIN);
	});

	describe('to allow another app in', () => {
		const CONSENT = '/oauth/consent?flow_id=f1';

		test.each<Step>([null, 'questionnaire', 'welcome', 'paywall'])(
			'is never interrupted, at step %s',
			async (step) => {
				account.step = step;
				const form = { email: 'ana@example.com', password: 'secret', next: CONSENT };
				expect(await send('/login', form)).toBe(CONSENT);
				expect(await walk(CONSENT)).toMatchObject({ path: [CONSENT] });
				expect(await pageAt('/login?next=' + encodeURIComponent(CONSENT))).toBe(CONSENT);
				expect(calls).not.toContain(PROGRESS);
				// Onboarding still waits for the rest.
				expect(await pageAt(TODAY)).toBe(step === 'paywall' ? PLANS : QUESTIONS);
			}
		);

		test('only that page', async () => {
			for (const next of ['/oauth/consents', '/oauth/consent/../../dashboard'])
				expect(await send('/login', { email: 'a@example.com', password: 's', next })).toBe(
					QUESTIONS
				);
		});
	});
});

describe('after Free or Pro', () => {
	const FROM_HOLDINGS = `${DONE}?from=holdings`;
	/** Presses "Continue with limited Norviq". */
	const goOn = () => request(`${PLANS}/continue`, {}).then(({ to }) => to);
	const atPlans = async (goal?: string, more: SessionData['flags'] = {}) => {
		account.step = 'paywall';
		await signedIn({
			...SESSIONS['is done with the questions'],
			...(goal && { onboardingQuestionnaireGoal: goal }),
			...more
		});
	};

	test.each([
		['control_spending', BUDGET],
		['track_portfolio', IMPORT],
		['build_wealth', IMPORT],
		['replace_spreadsheets', IMPORT]
	])('%s leads to %s', async (goal, path) => {
		await atPlans(goal);
		expect(await goOn()).toBe(path);
		expect(calls).toEqual([]);
		expect(await walk(path)).toMatchObject({ path: [path] });
		expect(account.finished).toBe(false);
	});

	test.each([
		['the server takes it', false],
		['the write fails', true]
	])('save_for_something is finished before its page opens: %s', async (_name, fails) => {
		await atPlans('save_for_something');
		if (fails) broken.add(WRITE);
		expect(await goOn()).toBe(GOALS);
		expect(calls).toEqual([WRITE]);
		expect(account.finished).toBe(!fails);
		expect(await flag('posthogCaptureProps')).toBe('{"via":"goals"}');
		expect(await walk(GOALS)).toMatchObject({ path: [GOALS] });

		// The next sign-in: the server decides, and it has the answers.
		account.answers = { goal: 'save_for_something' };
		await signedIn();
		const seen = [await pageAt(TODAY)];
		if (fails) seen.push(...[await goOn()].filter((to) => to !== null));
		expect(seen).toEqual(fails ? [PLANS, GOALS] : [TODAY]);
	});

	test('save_for_something with a page set aside ends there', async () => {
		await atPlans('save_for_something', { onboardingPendingNext: JOIN });
		expect(await goOn()).toBe(JOIN);
		expect(account.finished).toBe(true);
		expect(await flag('onboardingPendingNext')).toBeUndefined();
		expect(await walk(JOIN)).toMatchObject({ path: [JOIN] });
	});

	test.each<[string, Stored | null, string]>([
		['an answer from another device', { goal: 'control_spending' }, BUDGET],
		['a goal of the phone', { goal: 'planLongTerm' }, IMPORT],
		['another goal of the phone', { goal: 'seeWhereMoneyGoes' }, BUDGET],
		['no goal', { painPoints: ['manual_tracking'] }, IMPORT],
		['nothing stored', null, IMPORT]
	])('%s is read from the server', async (_name, stored, path) => {
		await atPlans();
		account.answers = stored;
		expect(await goOn()).toBe(path);
		expect(calls).toEqual([ANSWERS]);
	});

	test('answers that cannot be read lead to the holdings, after three seconds at most', async () => {
		await atPlans();
		account.answers = { goal: 'control_spending' };
		broken.add(ANSWERS);
		const limit = vi.spyOn(AbortSignal, 'timeout');
		expect(await goOn()).toBe(IMPORT);
		expect(limit.mock.calls).toEqual([[3000]]);
	});

	test('skipped: finished and on Today, without asking for the answers', async () => {
		await atPlans(undefined, SESSIONS['skipped the questions']);
		expect(await goOn()).toBe(TODAY);
		expect(calls).toEqual([WRITE]);
		expect(account.finished).toBe(true);
		expect(await flag('posthogCaptureProps')).toBe('{"via":"skip_questions"}');
		expect(await walk(TODAY)).toMatchObject({ path: [TODAY] });
	});

	test('answers still open in another tab come first', async () => {
		await atPlans(undefined, SESSIONS['skipped the questions']);
		await send(`${QUESTIONS}?step=goal`, { goal: 'save_for_something' });
		expect(await goOn()).toBe(QUESTIONS);
		expect(account.finished).toBe(false);

		expect(await send(`${QUESTIONS}?step=about`)).toBe(GOALS);
		expect(account.answers).toMatchObject({ goal: 'save_for_something' });
	});

	test('pressed again in an old tab it changes nothing', async () => {
		await signedIn({ onboardingComplete: true, onboardingQuestionnaireGoal: 'save_for_something' });
		expect(await goOn()).toBe(TODAY);
		expect(calls).toEqual([]);
	});

	test.each<[string, string, [string, Record<string, string>]]>([
		['import', IMPORT, [IMPORT, { way: 'later' }]],
		['budget', BUDGET, ['/onboarding/skip', { step: 'budget' }]]
	])('leaving out the step %s ends at the last page', async (step, page, press) => {
		await atPlans('control_spending', { onboardingPendingNext: JOIN });
		await goOn();
		expect(await pageAt(page)).toBe(page);

		const { to } = await request(...press);
		expect(to).toBe(DONE);
		expect(await flag('posthogCaptureProps')).toBe(`{"via":"skip_${step}"}`);
		expect(account.finished).toBe(true);
		expect(await walk(DONE)).toMatchObject({ path: [DONE] });
		expect(await send('/onboarding/complete')).toBe(JOIN);
	});

	test('holdings typed in by hand end at the last page, and the page set aside follows', async () => {
		await atPlans('track_portfolio', { onboardingPendingNext: JOIN });
		await goOn();
		const row = { row_0_symbol: 'AAPL', row_0_shares: '1', row_0_buy_price: '10' };
		expect((await request(`${IMPORT}/manual`, row)).to).toBe(FROM_HOLDINGS);
		expect(await walk(FROM_HOLDINGS)).toMatchObject({ path: [FROM_HOLDINGS] });
		expect(await send('/onboarding/complete')).toBe(JOIN);
		expect(account.finished).toBe(true);
	});
});
