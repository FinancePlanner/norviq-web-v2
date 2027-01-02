import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect, type Cookies } from '@sveltejs/kit';
import { seal, unseal, SESSION_COOKIE, type SessionData } from '#lib/server/session.js';

const SECRET = 'test-secret';
// config() reads every key; a Proxy answers undefined (the default) for all but these.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ SESSION_SECRET: 'test-secret', BACKEND_URL: 'http://backend.test' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

const { handle } = await import('./hooks.server.js');
const landing = await import('./routes/(public)/+page.server.js');
const invite = await import('./routes/(public)/i/[code]/+page.server.js');
const groupInvite = await import('./routes/(public)/g/[code]/+page.server.js');
const { terminalSessionExpired } =
	await import('#lib/features/planning-tools/terminal/terminal.server.js');
const { pilotLoadFailure } = await import('#lib/features/settings-admin/pilots/gate.server.js');

type Event = Parameters<typeof handle>[0]['event'];

const now = () => Math.floor(Date.now() / 1000);

/** What the backend answers, by path. Nothing leaves the process. */
let backend: (path: string) => Response | Promise<Response>;
let asked: string[];

const json = (status: number, body: unknown = {}) => Response.json(body, { status });

beforeEach(() => {
	asked = [];
	backend = () => json(500);
	vi.stubGlobal('fetch', (input: URL) => {
		asked.push(input.pathname);
		// In then(), so a stub that throws rejects as a failed fetch does.
		return Promise.resolve(input.pathname).then(backend);
	});
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

const authBody = (n: string) => ({
	token: `access-${n}`,
	refreshToken: `refresh-${n}`,
	expiresIn: 900,
	refreshExpiresIn: 86400,
	userId: 'u1',
	username: 'ana',
	email: 'ana@example.com'
});

/**
 * A browser holding a session whose access token expires in `expiresIn`
 * seconds. lastSeen is old enough that the idle clock is due as well.
 */
async function browser(
	expiresIn: number,
	flags: SessionData['flags'] = { onboardingComplete: true }
) {
	const data: SessionData = {
		auth: {
			accessToken: 'access-old',
			refreshToken: 'refresh-old',
			tokenExpiresAt: now() + expiresIn,
			refreshExpiresAt: now() + 86400,
			userId: 'u1',
			username: 'ana',
			email: 'ana@example.com'
		},
		flags,
		lastSeen: now() - 300
	};
	const store = new Map([[SESSION_COOKIE, await seal(data, SECRET)]]);
	return {
		store,
		session: () => {
			const raw = store.get(SESSION_COOKIE);
			return raw ? unseal(raw, SECRET) : Promise.resolve(null);
		}
	};
}
type Browser = Awaited<ReturnType<typeof browser>>;

interface Outcome {
	/** The Set-Cookie headers of the response, in order. */
	writes: Array<{ name: string; value: string | null }>;
	/** The browser receives the response. */
	land: () => void;
	/** The session the route code saw; undefined when it never ran. */
	auth?: string;
	/** What the route code returned. */
	data?: unknown;
	reached: boolean;
	redirect?: string;
	status?: number;
}

/** One request with the cookies the browser holds now; `route` is the route's own code. */
async function request(
	b: Browser,
	routeId: string,
	opts: { method?: string; route?: (event: Event) => unknown } = {}
): Promise<Outcome> {
	const seen = new Map(b.store);
	const writes: Outcome['writes'] = [];
	const cookies = {
		get: (n: string) => seen.get(n),
		getAll: () => [...seen].map(([name, value]) => ({ name, value })),
		set: (name: string, value: string) => {
			seen.set(name, value);
			writes.push({ name, value });
		},
		delete: (name: string) => {
			seen.delete(name);
			writes.push({ name, value: null });
		}
	} as unknown as Cookies;
	const url = new URL('https://norviq.test/somewhere');
	const event = {
		cookies,
		url,
		request: new Request(url, { method: opts.method ?? 'GET' }),
		getClientAddress: () => '192.0.2.1',
		route: { id: routeId },
		params: { code: 'abcd1234' },
		setHeaders: () => undefined,
		locals: {}
	} as unknown as Event;

	const out: Outcome = {
		writes,
		reached: false,
		land: () => {
			for (const { name, value } of writes) {
				if (value === null) b.store.delete(name);
				else b.store.set(name, value);
			}
		}
	};
	try {
		const res = await handle({
			event,
			resolve: async () => {
				out.reached = true;
				out.auth = event.locals.session.auth?.accessToken;
				out.data = await opts.route?.(event);
				return new Response('ok');
			}
		});
		out.status = res.status;
	} catch (thrown) {
		if (isRedirect(thrown)) {
			out.redirect = thrown.location;
			out.status = thrown.status;
		} else if (isHttpError(thrown)) out.status = thrown.status;
		else throw thrown;
	}
	return out;
}

const APP = '/(app)/dashboard';
const failures: Array<[string, () => Response]> = [
	[
		'a transport error',
		() => {
			throw new TypeError('network down');
		}
	],
	['a 503', () => json(503)],
	['a 429', () => json(429)]
];

// After sign-in a file would only be saved, and the reader would stay on the sign-in page.
it('a spreadsheet asked for without a session leads back to the goals', async () => {
	const b = await browser(600);
	b.store.clear();
	const r = await request(b, '/(app)/goals/workbook.xlsx');
	expect(r).toMatchObject({ reached: false, redirect: '/login?next=%2Fgoals' });
});

describe('confirming a purchase', () => {
	// The group a route sits in decides what the hook asks for, so it comes from the file.
	const [[file, route]] = Object.entries(
		import.meta.glob<{ POST: (event: never) => Promise<Response> }>(
			'./routes/**/billing/restore/+server.ts'
		)
	);
	const routeId = file.slice('./routes'.length, -'/+server.ts'.length);
	const restore = async (b: Browser) => {
		const { POST } = await route();
		return request(b, routeId, {
			method: 'POST',
			route: async (event) => (await POST(event as never)).json()
		});
	};
	beforeEach(() => {
		backend = (path) =>
			path === '/v1/billing/restore'
				? json(200, { isPremium: true, plan: 'pro_monthly' })
				: json(200, { funnelStep: 'paywall' });
	});

	it.each([
		['in the middle of onboarding', {}],
		['once it is finished', { onboardingComplete: true }]
	])('works %s', async (_name, flags) => {
		const r = await restore(await browser(600, flags));
		expect(r).toMatchObject({
			reached: true,
			status: 200,
			data: { isPremium: true, plan: 'pro_monthly' }
		});
		expect(asked).toEqual(['/v1/billing/restore']);
	});

	it('needs someone who is signed in', async () => {
		const b = await browser(600);
		b.store.clear();
		expect(await restore(b)).toMatchObject({
			reached: false,
			redirect: '/login?next=%2Fsomewhere'
		});
		expect(asked).toEqual([]);
	});
});

describe('token refresh', () => {
	it('stores the new tokens when the refresh succeeds', async () => {
		const b = await browser(30);
		backend = () => json(200, authBody('new'));
		const r = await request(b, APP);
		r.land();
		expect(r.auth).toBe('access-new');
		expect((await b.session())?.auth?.refreshToken).toBe('refresh-new');
		expect((await b.session())?.flags.onboardingComplete).toBe(true);
	});

	it('still renews the idle clock when no refresh is due', async () => {
		const b = await browser(600);
		(await request(b, APP)).land();
		expect(asked).toEqual([]);
		expect((await b.session())?.lastSeen).toBeGreaterThanOrEqual(now() - 5);
		expect((await b.session())?.auth?.accessToken).toBe('access-old');
	});

	describe('fails while the access token is still valid', () => {
		it.each([...failures, ['a 401', () => json(401)] as [string, () => Response]])(
			'%s: carries on with the token and writes no session cookie',
			async (_name, answer) => {
				const b = await browser(30);
				backend = answer;
				const r = await request(b, APP, {
					// Pages set session flags; that must not re-issue the spent token.
					route: (event) => event.locals.session.set('seen', true)
				});
				expect(r).toMatchObject({ reached: true, auth: 'access-old', status: 200 });
				expect(r.writes).toEqual([]);
			}
		);
	});

	describe('fails without a verdict after the token expired', () => {
		it.each(failures)('%s: answers 503 and leaves the cookie alone', async (_name, answer) => {
			const b = await browser(-10);
			backend = answer;
			for (const route of [APP, '/(onboarding)/onboarding', '/api/[...path]']) {
				const r = await request(b, route);
				expect(r).toMatchObject({ reached: false, status: 503 });
				expect(r.writes).toEqual([]);
			}
		});

		it('recovers on the next request once the API is back', async () => {
			const b = await browser(-10);
			backend = () => json(502);
			(await request(b, APP)).land();
			backend = () => json(200, authBody('new'));
			const r = await request(b, APP);
			expect(r).toMatchObject({ reached: true, auth: 'access-new' });
		});

		// The refresh endpoint is rate limited, so a dead token can get a 429 too.
		it.each(failures)('%s: /login still renders and OAuth can start', async (_name, answer) => {
			const b = await browser(-10);
			backend = answer;
			const login = await request(b, '/(guest)/login');
			expect(login).toMatchObject({ reached: true, auth: undefined, status: 200 });
			expect(login.writes).toEqual([]);

			const start = await request(b, '/(guest)/auth/oauth/[provider]/start', {
				route: (event) => event.locals.session.set('oauthFlowId', 'f1')
			});
			start.land();
			expect((await b.session())?.flags).toEqual({ oauthFlowId: 'f1' });
		});

		// The real loads: `/` sends a signed-in reader to the dashboard, and the invite
		// pages ask the backend about them. Neither has a token to use here.
		const pages: Array<[string, (event: never) => unknown, object]> = [
			['/(public)', landing.load, { vm: { publicBaseURL: 'http://localhost:5173' } }],
			[
				'/(public)/i/[code]',
				invite.load,
				{ vm: { loginURL: '/login?next=%2Fi%2Fabcd1234', inviteError: '' } }
			],
			[
				'/(public)/g/[code]',
				groupInvite.load,
				{ vm: { loginURL: '/login?next=%2Fg%2Fabcd1234', inviteError: '' } }
			]
		];
		it.each(pages)('%s renders as signed out', async (route, load, data) => {
			for (const [, answer] of failures) {
				const b = await browser(-10);
				backend = answer;
				asked = [];
				const r = await request(b, route, { route: (event) => load(event as never) });
				expect(r).toMatchObject({ reached: true, status: 200, auth: undefined, data });
				expect(r.writes).toEqual([]);
				expect(asked).toEqual(['/v1/auth/refresh']);
			}
		});

		it('gives up on a refresh that hangs, like a transport error', async () => {
			const b = await browser(-10);
			const timer = new AbortController();
			const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal);
			vi.stubGlobal(
				'fetch',
				(_input: URL, init: RequestInit) =>
					new Promise((_resolve, reject) => {
						if (!init.signal) reject(new Error('the refresh has no timeout'));
						init.signal?.addEventListener('abort', () => reject(new Error('timed out')));
						timer.abort();
					})
			);
			const r = await request(b, APP);
			expect(timeout).toHaveBeenCalledWith(10_000);
			expect(r).toMatchObject({ reached: false, status: 503 });
			expect(r.writes).toEqual([]);
		});
	});

	describe('is refused after the token expired', () => {
		beforeEach(() => {
			backend = () => json(401);
		});

		it('sends the reader to /login without touching the cookie', async () => {
			const b = await browser(-10);
			const r = await request(b, APP);
			expect(r).toMatchObject({ reached: false, redirect: '/login?next=%2Fsomewhere' });
			expect(r.writes).toEqual([]);
		});

		it('writes nothing when a page only clears state it does not have', async () => {
			const b = await browser(-10);
			const r = await request(b, '/auth/oauth/[provider]/callback', {
				route: (event) => event.locals.session.remove('oauthFlowId')
			});
			expect(r.writes).toEqual([]);
		});

		it('renders /login instead of looping, and a sign-in there sticks', async () => {
			const b = await browser(-10);
			(await request(b, APP)).land();
			const login = await request(b, '/(guest)/login');
			login.land();
			expect(login).toMatchObject({ reached: true, auth: undefined, status: 200 });

			const submit = await request(b, '/(guest)/login', {
				method: 'POST',
				route: (event) => event.locals.session.saveAuth(authBody('signin'))
			});
			submit.land();
			backend = (path) =>
				path === '/v1/onboarding' ? json(200, { funnelCompletedAt: '2026-01-01' }) : json(500);
			expect(await request(b, APP)).toMatchObject({ reached: true, auth: 'access-signin' });
		});

		it('keeps the state of an MFA or OAuth sign-in started from the dead session', async () => {
			const mfa = await browser(-10);
			const challenge = { challengeId: 'c1', maskedDestination: 'a***', resendAvailableIn: 30 };
			const first = await request(mfa, '/(guest)/login', {
				method: 'POST',
				route: (event) => event.locals.session.saveMFA(challenge)
			});
			first.land();
			expect(await mfa.session()).toMatchObject({ mfa: challenge });
			expect((await mfa.session())?.auth).toBeUndefined();

			const oauth = await browser(-10);
			const start = await request(oauth, '/(guest)/auth/oauth/[provider]/start', {
				route: (event) => event.locals.session.set('oauthFlowId', 'f1')
			});
			start.land();
			expect((await oauth.session())?.flags).toEqual({ oauthFlowId: 'f1' });
		});
	});

	describe.each([
		['just before expiry', 30],
		['after expiry', -10]
	])('two overlapping requests, %s', (_name, expiresIn) => {
		it.each(['loser', 'winner'])('stay signed in when the %s lands last', async (last) => {
			const b = await browser(expiresIn);
			// Single use: the first refresh wins, the second gets a 401.
			let spent = false;
			backend = () => {
				if (spent) return json(401);
				spent = true;
				return json(200, authBody('new'));
			};
			// Both requests leave with the old cookie.
			const winner = await request(b, APP);
			const loser = await request(b, APP);
			for (const r of last === 'loser' ? [winner, loser] : [loser, winner]) r.land();

			expect((await b.session())?.auth?.refreshToken).toBe('refresh-new');
			// The loser's redirect to /login bounces back into the app.
			const next = await request(b, '/(guest)/login');
			expect(next.redirect).toBe('/dashboard');
		});
	});

	describe.each<[string, (event: Event) => unknown]>([
		['the terminal', (event) => terminalSessionExpired(event)],
		['pilots', (event) => pilotLoadFailure(event, 401)]
	])('the API refuses the access token on %s', (_name, refusedPage) => {
		it('leaves the cookie alone when the token expired after a failed refresh', async () => {
			const b = await browser(30);
			backend = () => json(401);
			vi.useFakeTimers({ toFake: ['Date'] });
			const r = await request(b, APP, {
				route: (event) => {
					vi.setSystemTime(Date.now() + 31_000);
					return refusedPage(event);
				}
			});
			expect(r.redirect).toBe('/login?next=%2Fsomewhere');
			expect(r.writes).toEqual([]);
		});

		it.each([
			['after a failed refresh', 30],
			['with no refresh due', 600]
		])('clears a token revoked early, %s', async (_when, expiresIn) => {
			for (const flags of [{ onboardingComplete: true }, { onboardingComplete: null }]) {
				const b = await browser(expiresIn);
				backend = () => json(401);
				const r = await request(b, APP, {
					route: async (event) => {
						event.locals.session.data.flags = flags.onboardingComplete ? flags : {};
						await refusedPage(event);
					}
				});
				r.land();
				expect(r.redirect).toBe('/login?next=%2Fsomewhere');
				// Otherwise /login would send the reader straight back here.
				expect((await b.session())?.auth).toBeUndefined();
			}
		});
	});

	it('an MFA sign-in after a failed refresh does not store the spent tokens', async () => {
		const b = await browser(30);
		backend = () => json(401);
		const challenge = { challengeId: 'c1', maskedDestination: 'a***', resendAvailableIn: 30 };
		const r = await request(b, '/(guest)/login', {
			method: 'POST',
			route: (event) => event.locals.session.saveMFA(challenge)
		});
		r.land();
		expect(await b.session()).toMatchObject({ mfa: challenge });
		expect((await b.session())?.auth).toBeUndefined();
	});

	it.each([
		['refused', () => json(401)],
		['unavailable', () => json(503)]
	])('sign-out clears the cookie even when the refresh is %s', async (_name, answer) => {
		for (const expiresIn of [30, -10]) {
			const b = await browser(expiresIn);
			backend = answer;
			const r = await request(b, '/logout', {
				method: 'POST',
				// As /logout does: destroy, then queue the analytics event.
				route: async (event) => {
					event.locals.session.destroy();
					await event.locals.session.set('posthogCaptureEvent', 'user_logged_out');
				}
			});
			r.land();
			expect(r.reached).toBe(true);
			expect((await b.session())?.auth).toBeUndefined();
			expect((await b.session())?.flags).toEqual({ posthogCaptureEvent: 'user_logged_out' });
		}
	});
});
