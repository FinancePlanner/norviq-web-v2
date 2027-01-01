import { expect, test, vi } from 'vitest';

const holdings = vi.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
	positions: []
});
const share = vi.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({});
const options = vi.fn<() => Promise<unknown>>();
vi.mock('#lib/features/portfolio/holdings/holdings.server.js', () => ({
	loadHoldingsViewModel: (...a: unknown[]) => holdings(...a),
	loadShareLink: (...a: unknown[]) => share(...a),
	loadPortfolioOptions: () => options(),
	shareScope: (id: string) => id || 'all',
	buildOnePageRows: () => ({ rows: [], other: null }),
	ONE_PAGE_MAX_ROWS: 20
}));

const { load } = await import('./+page.server.js');

test.each([
	['', [{ id: 'p1' }, { id: 'p2', isDefault: true }], 'p2'],
	['?portfolio=p3', [{ id: 'p1' }], 'p3'],
	['', null, '']
])('one page "%s" shows one portfolio', async (search, list, id) => {
	options.mockResolvedValue(list);
	holdings.mockClear();
	const res = (await load({
		url: new URL('http://x/portfolio/one-page' + search)
	} as Parameters<typeof load>[0])) as { vm: { portfolioID: string } };
	expect(holdings.mock.calls[0][2]).toBe(id);
	expect(share).toHaveBeenLastCalledWith(expect.anything(), id || 'all');
	expect(res.vm.portfolioID).toBe(id);
});
