import { expect, test, vi } from 'vitest';

let details: Record<string, unknown> = {};
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	apiJSON: (_event: unknown, _method: string, path: string) =>
		Promise.resolve(path === '/v1/market/details' ? details : null)
}));
vi.mock('#lib/server/env.js', async (original) => ({
	...(await original<typeof import('#lib/server/env.js')>()),
	config: () => ({ publicBaseURL: 'https://example.test', publicAPIToken: 'stub' })
}));

const { loadPublicStockViewModel } = await import('./load.server.js');

test.each([
	[1.5, '+1.50%', 'positive'],
	[-2, '-2.00%', 'negative'],
	[0, '+0.00%', 'neutral'],
	// Unknown is not zero: the page shows the price alone.
	[undefined, '', ''],
	[null, '', '']
])('a day change of %s shows as "%s"', async (changePercent, text, tone) => {
	details = { symbol: 'KO', company: 'Coca-Cola', latestPrice: 70, changePercent };
	const vm = await loadPublicStockViewModel(
		{} as Parameters<typeof loadPublicStockViewModel>[0],
		'KO'
	);
	expect(vm.price).toBe('$70.00');
	expect([vm.changePct, vm.changeTone]).toEqual([text, tone]);
});
