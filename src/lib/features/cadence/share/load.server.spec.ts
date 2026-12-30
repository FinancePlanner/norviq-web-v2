import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, expect, test, vi } from 'vitest';
import { APIError } from '#lib/server/api.js';
import { loadShareSet } from './load.server.js';

const apiJSON = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	apiJSON
}));
const event = {} as RequestEvent;

beforeEach(() => {
	apiJSON.mockReset();
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

test('asks for the set in the order picked and the page language', async () => {
	const set = { items: [{ symbol: 'B', name: null, lines: [] }], skipped: [] };
	apiJSON.mockResolvedValue(set);
	expect(await loadShareSet(event, ['B', 'A'], 'pt-PT')).toEqual({ state: 'ok', set });
	expect(apiJSON).toHaveBeenCalledWith(event, 'GET', '/v1/cadence/share', null, {
		query: { symbols: 'B,A', lang: 'pt-PT' }
	});
});

test('asks nothing without symbols', async () => {
	expect((await loadShareSet(event, [], 'en')).state).toBe('ok');
	expect(apiJSON).not.toHaveBeenCalled();
});

test('tells "off" from a failure', async () => {
	apiJSON.mockRejectedValueOnce(new APIError(404, 'Not Found'));
	expect((await loadShareSet(event, ['A'], 'en')).state).toBe('off');
	apiJSON.mockRejectedValueOnce(new Error('down'));
	expect((await loadShareSet(event, ['A'], 'en')).state).toBe('error');
	apiJSON.mockResolvedValueOnce({ items: 'no' });
	expect((await loadShareSet(event, ['A'], 'en')).state).toBe('error');
});
