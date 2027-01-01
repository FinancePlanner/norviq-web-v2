import { beforeEach, expect, test, vi } from 'vitest';

let sentiment: unknown = null;
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	apiJSON: (_event: unknown, _method: string, path: string) =>
		Promise.resolve(path.startsWith('/v1/insights/tickers/') ? sentiment : null)
}));
vi.mock('#lib/server/env.js', async (original) => ({
	...(await original<typeof import('#lib/server/env.js')>()),
	config: () => ({ publicBaseURL: 'https://example.test', publicAPIToken: 'stub' })
}));

const { loadPublicStockViewModel } = await import('./load.server.js');
const load = () =>
	loadPublicStockViewModel({} as Parameters<typeof loadPublicStockViewModel>[0], 'TSLA');

beforeEach(() => {
	sentiment = null;
});

test('shows the sentiment measured from headlines, and says so in the description', async () => {
	sentiment = { aggregate: { label: 'bullish', score: 0.2, postCount: 20 }, posts: [] };
	const vm = await load();
	expect(vm.sentiment).toEqual({ present: true, label: 'bullish', score: '+0.20', postCount: 20 });
	expect(vm.metaDescription).toBe(
		'TSLA (TSLA) price, 12-month trend, earnings history, and news sentiment. Free stock analysis from Norviq.'
	);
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
			'TSLA (TSLA) price, 12-month trend, and earnings history. Free stock analysis from Norviq.'
		);
	}
});
