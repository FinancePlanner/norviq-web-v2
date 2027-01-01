import { beforeEach, expect, test, vi } from 'vitest';

const loadPortfolioOptions = vi.fn<() => Promise<unknown>>();
const loadHoldingsViewModel = vi.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>();
vi.mock('#lib/features/portfolio/holdings/holdings.server.js', () => ({
	loadHoldingsViewModel: (...a: unknown[]) => loadHoldingsViewModel(...a),
	loadPortfolioOptions: () => loadPortfolioOptions()
}));
vi.mock('#lib/features/portfolio/workspace/pilots.server.js', () => ({
	pilotFollowingByPortfolio: vi.fn<() => unknown>().mockResolvedValue({})
}));
vi.mock('#lib/server/app-context.js', () => ({
	loadBillingContext: vi.fn<() => unknown>().mockResolvedValue({})
}));

const { load } = await import('./+page.server.js');

beforeEach(() => {
	loadHoldingsViewModel.mockReset();
	loadHoldingsViewModel.mockResolvedValue({ addPosition: {}, selectedPortfolio: '' });
	loadPortfolioOptions.mockResolvedValue([
		{ id: 'p1', name: 'Main' },
		{ id: 'p2', name: 'Retire', isDefault: true },
		{ id: 'p3', name: 'Other' }
	]);
});

const open = async (search: string) =>
	(await load({
		url: new URL('http://x/portfolio' + search)
	} as Parameters<typeof load>[0])) as {
		vm: { selectedPortfolio: string; addPosition: { portfolioID: string } };
	};

test.each([
	['the default portfolio', 'p2', undefined],
	['the first without a default', 'p1', [{ id: 'p1' }, { id: 'p3' }]]
])('without ?portfolio= the page is %s', async (_name, id, list) => {
	if (list) loadPortfolioOptions.mockResolvedValue(list);
	const { vm } = await open('');
	expect(loadHoldingsViewModel.mock.calls[0][2]).toBe(id);
	expect(vm.selectedPortfolio).toBe(id);
	expect(vm.addPosition.portfolioID).toBe(id);
});

test.each([[null], [[]]])('with the portfolio list %j it asks for no portfolio', async (list) => {
	loadPortfolioOptions.mockResolvedValue(list);
	await open('');
	expect(loadHoldingsViewModel.mock.calls[0][2]).toBe('');
});

test('?portfolio=<id> selects that list (the param import redirects emit)', async () => {
	const res = (await load({
		url: new URL('http://x/portfolio?portfolio=p2')
	} as Parameters<typeof load>[0])) as { vm: { selectedPortfolio: string } };
	expect(loadHoldingsViewModel.mock.calls[0][2]).toBe('p2');
	expect(res.vm.selectedPortfolio).toBe('p2');
});

test('?add=position&symbol= opens the add form on that stock', async () => {
	const symbolOf = async (search: string) => {
		loadHoldingsViewModel.mockResolvedValue({ addPosition: { symbol: '' } });
		const { vm } = (await load({
			url: new URL('http://x/portfolio' + search)
		} as Parameters<typeof load>[0])) as {
			vm: { showAddPosition: boolean; addPosition: { symbol: string } };
		};
		return [vm.showAddPosition, vm.addPosition.symbol];
	};
	expect(await symbolOf('?add=position&symbol=nvda')).toEqual([true, 'NVDA']);
	expect(await symbolOf('?add=position&symbol=BRK.B')).toEqual([true, 'BRK.B']);
	expect(await symbolOf('?add=position&symbol=<b>')).toEqual([true, '']);
	expect(await symbolOf('?symbol=nvda')).toEqual([false, '']);
});
