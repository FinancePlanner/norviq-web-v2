import { beforeEach, expect, test, vi } from 'vitest';

let answer: () => unknown = () => undefined;
const asked: string[] = [];
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	apiJSON: (...args: [unknown, string, string, unknown?, { signal?: AbortSignal }?]) => {
		const [, method, path, , opts] = args;
		asked.push(`${method} ${path}${opts?.signal ? ' with a time limit' : ''}`);
		const body = answer();
		return body instanceof Error ? Promise.reject(body) : Promise.resolve(body);
	}
}));

const { loadMarketMood } = await import('./load.server.js');
const { APIError } = await import('#lib/server/api.js');
const event = {} as Parameters<typeof loadMarketMood>[0];
const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(() => {
	asked.length = 0;
	warn.mockClear();
});

test('reads the mood', async () => {
	answer = () => ({ status: 'ready', score: 62, band: 'greed', asOf: '2026-12-24' });
	expect(await loadMarketMood(event)).toMatchObject({ score: 62, band: 'Greed' });
	expect(asked).toEqual(['GET /v1/market/mood with a time limit']);
});

test('is quietly absent when the feature is off or has no reading yet', async () => {
	answer = () => new APIError(404, 'Not Found');
	expect(await loadMarketMood(event)).toBeNull();
	answer = () => ({ status: 'pending' });
	expect(await loadMarketMood(event)).toBeNull();
	expect(warn).not.toHaveBeenCalled();
});

test('a failure or an odd body never breaks the page', async () => {
	for (const body of [new APIError(502, 'Bad Gateway'), 'nope', null, { status: 1 }]) {
		answer = () => body;
		expect(await loadMarketMood(event)).toBeNull();
	}
	expect(warn).toHaveBeenCalledTimes(4);
});
