import { isHttpError, type RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as chart } from './builder/chart/+server.js';
import { GET as csv } from './builder/csv/+server.js';
import { GET as transcript } from './earnings/transcript/+server.js';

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
afterEach(() => vi.unstubAllGlobals());

const upgrade = () =>
	Response.json({ error: true, reason: 'No.', code: 'upgrade_required' }, { status: 403 });

/** What an endpoint of the page answers, and what it asks the API for. */
async function ask(get: unknown, query: string, billing: () => Response, answer: () => Response) {
	const asked: string[] = [];
	vi.stubGlobal('fetch', (input: URL | Request) => {
		const { pathname } = new URL(input instanceof Request ? input.url : input);
		if (pathname === '/v1/billing/me') return Promise.resolve(billing());
		asked.push(pathname);
		return Promise.resolve(answer());
	});
	const event = {
		params: { symbol: 'nvda' },
		url: new URL('http://x/?' + query),
		request: new Request('http://x/'),
		getClientAddress: () => '192.0.2.1',
		locals: { locale: 'en', session: { accessToken: 'token' } }
	} as unknown as RequestEvent;
	try {
		const res = await (get as (event: RequestEvent) => Promise<Response>)(event);
		return { status: res.status, body: await res.text(), asked };
	} catch (err) {
		if (!isHttpError(err)) throw err;
		return { status: err.status, body: '', asked };
	}
}

const unknown = () => new Response(null, { status: 503 });
const free = () => Response.json({ isPro: false, features: [] });

describe.each([
	['the chart', chart, 'metrics=revenue', '/v1/market/chart-builder/NVDA'],
	['its export', csv, 'metrics=revenue', '/v1/market/chart-builder/NVDA/csv'],
	['a transcript', transcript, 'date=2026-10-15', '/v1/market/earnings/NVDA/transcript']
])('%s', (_name, get, query, path) => {
	it('is left to the API while the plan is not known', async () => {
		const { body, asked } = await ask(get, query, unknown, upgrade);
		expect(asked).toEqual([path]);
		expect(body).toContain('Your plan could not be confirmed.');
	});

	it('is refused to a free account without a request', async () => {
		expect(await ask(get, query, free, upgrade)).toMatchObject({ status: 402, asked: [] });
	});
});
