import { isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { load } from '../[tab]/+page.server.js';
import * as edit from './edit/+server.js';

// config() reads every key; a Proxy answers undefined (the default) for all but these.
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

const VALUATION = '/v1/stocks/symbol/NVDA/valuation';
const range = (low: number, high: number) => ({ low, high });

let isPro = true;
let stored: unknown;
/** The status the API answers a save with. */
let saves = 200;
let sent: { method: string; path: string; body: unknown }[] = [];

beforeEach(() => {
	isPro = true;
	stored = undefined;
	saves = 200;
	sent = [];
	vi.stubGlobal('fetch', (input: URL | Request, init: RequestInit = {}) => {
		const { pathname } = new URL(input instanceof Request ? input.url : input);
		if (pathname === '/v1/billing/me')
			return Promise.resolve(Response.json({ isPro, features: [] }));
		const method = init.method ?? 'GET';
		if (method !== 'GET') {
			const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
			sent.push({ method, path: pathname, body });
			return Promise.resolve(Response.json({}, { status: saves }));
		}
		const answer = pathname === VALUATION ? stored : undefined;
		if (typeof answer === 'function')
			return Promise.resolve((answer as () => Response | Promise<Response>)());
		return Promise.resolve(
			answer === undefined ? new Response(null, { status: 404 }) : Response.json(answer)
		);
	});
});
afterEach(() => vi.unstubAllGlobals());

const FORM = {
	bear_low: '80',
	bear_high: '100',
	base_low: '120',
	base_high: '140',
	bull_low: '160',
	bull_high: '200,5',
	rationale: 'Data centres',
	target_date: '2027-06-30'
};
const SAVED = {
	symbol: 'NVDA',
	bearCase: range(80, 100),
	baseCase: range(120, 140),
	bullCase: range(160, 200.5),
	rationale: 'Data centres',
	targetDate: '2027-06-30'
};

const at = (path: string, init?: RequestInit) =>
	({
		params: { symbol: 'nvda', tab: 'valuation' },
		url: new URL('http://x' + path),
		request: new Request('http://x' + path, init),
		getClientAddress: () => '192.0.2.1',
		locals: { locale: 'en', session: { accessToken: 'token' } },
		parent: () => Promise.resolve({ isPro, billingUnknown: false })
	}) as unknown as RequestEvent;

type Endpoint = (event: RequestEvent) => Promise<Response>;
const post = (accept: string, form: Record<string, string> = FORM) =>
	(edit.POST as Endpoint)(
		at('/portfolio/nvda/valuation/edit', {
			method: 'POST',
			headers: { accept },
			body: new URLSearchParams(form)
		})
	);

describe('/portfolio/nvda/valuation', () => {
	it('is a tab of the stock page', async () => {
		const page = await (load as (event: RequestEvent) => Promise<{ vm: unknown; title: string }>)(
			at('/portfolio/nvda/valuation')
		);
		expect(page.vm).toMatchObject({ symbol: 'NVDA', activeTab: 'valuation' });
		expect(page.title).toBe('NVDA - Valuation - Norviq');
	});
});

describe('/portfolio/nvda/valuation/edit', () => {
	const openForm = async () =>
		(await (edit.GET as Endpoint)(at('/portfolio/nvda/valuation/edit'))).json();

	it('gives the stored valuation, or an empty form when there is none', async () => {
		stored = SAVED;
		expect(await openForm()).toMatchObject({ panel: 'form', vm: { exists: true, bearLow: '80' } });
		stored = undefined;
		expect(await openForm()).toMatchObject({ panel: 'form', vm: { exists: false, bearLow: '' } });
	});

	it.each([
		['an error', () => new Response(null, { status: 503 })],
		['a body that is none', () => Response.json({ symbol: 'NVDA' })],
		['no answer', () => Promise.reject(new TypeError('fetch failed'))]
	])('offers no empty form when the stored one cannot be read: %s', async (_name, answer) => {
		stored = answer;
		expect(await openForm()).toEqual({
			panel: 'error',
			message: 'Your stored valuation could not be read. Try again in a moment.'
		});
	});

	it.each([400, 403, 409, 500])('says that the API refused to save it (%d)', async (status) => {
		stored = SAVED;
		saves = status;
		const res = await post('application/json');
		expect(await res.json()).toEqual({
			panel: 'error',
			message: 'Could not save valuation. Check your ranges and try again.'
		});
	});

	it.each([
		['a first valuation', undefined, 'POST'],
		['a changed one', SAVED, 'PUT']
	])('saves %s and tells the dialog where to go', async (_name, before, method) => {
		stored = before;
		const res = await post('application/json');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ redirect: '/portfolio/nvda' });
		expect(sent).toEqual([{ method, path: VALUATION, body: SAVED }]);
	});

	it('saves a plain form and sends the browser on', async () => {
		const answer = await post('text/html').catch((err: unknown) => err);
		expect(isRedirect(answer) && answer).toMatchObject({
			status: 303,
			location: '/portfolio/nvda'
		});
		expect(sent).toHaveLength(1);
	});

	it('saves nothing from a form it cannot read', async () => {
		const res = await post('application/json', { ...FORM, bear_low: '' });
		expect(await res.json()).toMatchObject({ panel: 'error' });
		expect(sent).toEqual([]);
	});

	it('refuses a free account', async () => {
		isPro = false;
		const answer = await post('application/json').catch((err: unknown) => err);
		expect(isHttpError(answer) && answer).toMatchObject({ status: 402 });
		expect(sent).toEqual([]);
	});
});
