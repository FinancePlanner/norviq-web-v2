import { beforeEach, expect, test, vi } from 'vitest';

let sentiment: unknown = null;
/** Path prefix -> the error the API answers with. */
let refused: Record<string, Error> = {};
let history: unknown = null;
let calls = 0;
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	apiJSON: (_event: unknown, _method: string, path: string) => {
		calls++;
		const error = Object.entries(refused).find(([prefix]) => path.startsWith(prefix))?.[1];
		if (error) return Promise.reject(error);
		if (path.startsWith('/v1/market/history/')) return Promise.resolve(history);
		return Promise.resolve(path.startsWith('/v1/insights/tickers/') ? sentiment : null);
	}
}));
vi.mock('#lib/server/env.js', async (original) => ({
	...(await original<typeof import('#lib/server/env.js')>()),
	config: () => ({ publicBaseURL: 'https://example.test', publicAPIToken: 'stub' })
}));

const { APIError } = await import('#lib/server/api.js');
const { cachedPublicStock, loadPublicStockViewModel } = await import('./load.server.js');
const event = {} as Parameters<typeof loadPublicStockViewModel>[0];
const load = () => loadPublicStockViewModel(event, 'TSLA');

beforeEach(() => {
	sentiment = null;
	history = null;
	refused = {};
	calls = 0;
	vi.useRealTimers();
});

test('shows the sentiment measured from headlines, and says so in the description', async () => {
	sentiment = { aggregate: { label: 'bullish', score: 0.2, postCount: 20 }, posts: [] };
	const vm = await load();
	expect(vm.sentiment).toEqual({ present: true, label: 'bullish', score: '+0.20', postCount: 20 });
	expect(vm.metaDescription).toBe(
		'TSLA (TSLA) price, earnings history, and news sentiment. Free stock analysis from Norviq.'
	);
});

test('promises a 12-month trend only when it has one', async () => {
	const bar = (date: string, close: number) => ({ date, close });
	history = { bars: [bar('2026-01-02T00:00:00Z', 100), bar('2026-12-31T00:00:00Z', 120)] };
	expect((await load()).metaDescription).toContain('price, 12-month trend, and earnings history.');
	history = { bars: [] };
	expect((await load()).metaDescription).not.toContain('12-month');
});

// The API answers "neutral" when it has nothing: that is no verdict.
test('has no sentiment, and does not promise any, without a single headline', async () => {
	for (const body of [
		{ aggregate: { label: 'neutral', score: null, postCount: 0 }, posts: [] },
		null
	]) {
		sentiment = body;
		const vm = await load();
		expect(vm.sentiment.present).toBe(false);
		expect(vm.metaDescription).toBe(
			'TSLA (TSLA) price and earnings history. Free stock analysis from Norviq.'
		);
	}
});

test('is incomplete when our own limit refused a call, or the name or price failed', async () => {
	expect((await load()).incomplete).toBe(false);
	for (const [path, error] of [
		['/v1/market/technicals/', new APIError(429, 'Rate limit exceeded.')],
		['/v1/market/profile/', new APIError(503, 'down')],
		['/v1/market/details', new TypeError('fetch failed')]
	] as const) {
		refused = { [path]: error };
		expect((await load()).incomplete, path).toBe(true);
	}
});

// These can last all day. Reloading every page each minute would not help.
test('is complete when a section is simply not available', async () => {
	refused = {
		'/v1/market/insider/': new APIError(503, 'provider is rate limited'),
		'/v1/market/earnings/': new APIError(402, 'not in the plan'),
		'/v1/market/technicals/': new APIError(404, 'not enough history'),
		'/v1/market/profile/': new APIError(404, 'unknown')
	};
	expect((await load()).incomplete).toBe(false);
});

test('keeps an incomplete page for one minute and a whole one for fifteen', async () => {
	vi.useFakeTimers();
	refused = { '/v1/market/': new APIError(429, 'Rate limit exceeded.') };
	expect((await cachedPublicStock(event, 'KO')).incomplete).toBe(true);
	const perPage = calls;
	vi.advanceTimersByTime(59_000);
	await cachedPublicStock(event, 'KO');
	expect(calls).toBe(perPage);

	refused = {};
	vi.advanceTimersByTime(2_000);
	expect((await cachedPublicStock(event, 'KO')).incomplete).toBe(false);
	expect(calls).toBe(2 * perPage);
	vi.advanceTimersByTime(14 * 60_000);
	await cachedPublicStock(event, 'KO');
	expect(calls).toBe(2 * perPage);
});
