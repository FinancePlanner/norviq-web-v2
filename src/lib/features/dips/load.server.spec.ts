import { beforeEach, expect, test, vi } from 'vitest';
import { distances, item } from './fixtures.js';

// A plain stub: the backend's answer, and the requests made.
let answer: () => unknown = () => undefined;
const asked: string[] = [];
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	// eslint-disable-next-line @typescript-eslint/require-await -- async so a throw is a rejection
	apiJSON: async (_event: unknown, method: string, path: string) => {
		asked.push(`${method} ${path}`);
		const body = answer();
		if (body instanceof Error) throw body;
		return body;
	}
}));

const { loadDips } = await import('./load.server.js');
const { APIError } = await import('#lib/server/api.js');

const event = {} as Parameters<typeof loadDips>[0];
const failed = { state: 'error', list: null };

beforeEach(() => {
	asked.length = 0;
	answer = () => undefined;
});

test('reads the one list asked for', async () => {
	const list = { asOf: '2026-12-18', items: [item('AAA', -0.1)] };
	answer = () => list;
	expect(await loadDips(event, 'watchlist')).toEqual({ state: 'ok', list });
	expect(asked).toEqual(['GET /v1/dips?scope=watchlist']);
});

test('an empty list is ok and empty', async () => {
	answer = () => ({ asOf: null, items: [] });
	expect(await loadDips(event, 'holdings')).toEqual({
		state: 'ok',
		list: { asOf: null, items: [] }
	});
});

test.each([401, 404, 503])('a %i is the error state', async (status) => {
	answer = () => new APIError(status, 'no');
	expect(await loadDips(event, 'holdings')).toEqual(failed);
});

test('a lost connection is the error state', async () => {
	answer = () => new Error('network');
	expect(await loadDips(event, 'holdings')).toEqual(failed);
});

test.each([
	['nothing', undefined],
	['no items', { asOf: null }],
	['a bare list', [item('AAA', -0.1)]],
	['an item without a symbol', { asOf: null, items: [{ status: 'ready' }] }]
])('a body with %s is the error state', async (_name, body) => {
	answer = () => body;
	expect(await loadDips(event, 'holdings')).toEqual(failed);
});

test('fills in what an item leaves out, so the page can draw it', async () => {
	answer = () => ({ items: [{ symbol: 'NEW', status: 'waiting' }] });
	expect(await loadDips(event, 'holdings')).toEqual({
		state: 'ok',
		list: {
			asOf: null,
			items: [{ symbol: 'NEW', status: 'waiting', sessions: 0, distances: {}, trend: [] }]
		}
	});
	answer = () => ({ asOf: null, items: [{ ...item('NIL', -0.1), trend: null }] });
	const { list } = await loadDips(event, 'holdings');
	expect(list?.items[0]).toMatchObject({ trend: [], distances: distances(-0.1) });
});
