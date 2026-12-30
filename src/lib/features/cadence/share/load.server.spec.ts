import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// config() reads every key; a Proxy answers undefined (the default) for all but these.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://api.test' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

import type { RequestEvent } from '@sveltejs/kit';
import { loadShareSet } from './load.server.js';

// The API client is the real one: a stub of it once hid a request that fetch refuses.
const asked: Request[] = [];
let answer: () => Response;
const event = {
	request: new Request('https://norviq.test/cadence/share'),
	locals: { session: { auth: null } },
	getClientAddress: () => '127.0.0.1'
} as unknown as RequestEvent;

beforeEach(() => {
	asked.length = 0;
	vi.stubGlobal('fetch', (url: URL, init: RequestInit) => {
		asked.push(new Request(url, init));
		return Promise.resolve(answer());
	});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
	vi.unstubAllGlobals();
});

test('asks for the set in the order picked and the page language', async () => {
	const set = { items: [{ symbol: 'B', name: null, lines: [] }], skipped: [] };
	answer = () => Response.json(set);
	expect(await loadShareSet(event, ['B', 'A'], 'pt-PT')).toEqual({ state: 'ok', set });
	const url = new URL(asked[0].url);
	expect(asked[0].method).toBe('GET');
	expect(url.pathname).toBe('/v1/cadence/share');
	expect(Object.fromEntries(url.searchParams)).toEqual({ symbols: 'B,A', lang: 'pt-PT' });
});

test('asks nothing without symbols', async () => {
	expect((await loadShareSet(event, [], 'en')).state).toBe('ok');
	expect(asked).toEqual([]);
});

test('tells "off" from a failure', async () => {
	answer = () => Response.json({ reason: 'Not Found' }, { status: 404 });
	expect((await loadShareSet(event, ['A'], 'en')).state).toBe('off');
	answer = () => Response.json({ reason: 'down' }, { status: 500 });
	expect((await loadShareSet(event, ['A'], 'en')).state).toBe('error');
	answer = () => Response.json({ items: 'no' });
	expect((await loadShareSet(event, ['A'], 'en')).state).toBe('error');
});
