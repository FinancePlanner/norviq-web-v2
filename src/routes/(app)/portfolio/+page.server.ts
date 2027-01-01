import type { PageServerLoad } from './$types';
import { isPro } from '#lib/billing.js';
import { defaultPortfolioID } from '#lib/features/portfolio/holdings/hero-vm.js';
import { loadBillingContext } from '#lib/server/app-context.js';
import { pilotFollowingFor } from '#lib/components/norviq/pilot-following.js';
import {
	loadHoldingsViewModel,
	loadPortfolioOptions
} from '#lib/features/portfolio/holdings/holdings.server.js';
import { pilotFollowingByPortfolio } from '#lib/features/portfolio/workspace/pilots.server.js';

// GET /portfolio — appHandler.PortfolioHoldings
export const load: PageServerLoad = async (event) => {
	const q = event.url.searchParams;
	const named = (q.get('portfolio') ?? '').trim();
	const listed = loadPortfolioOptions(event);
	// One portfolio for the whole page: the one in the address, else the default.
	// With no list to choose from, the requests stay unscoped.
	const chosen = named ? Promise.resolve(named) : listed.then(defaultPortfolioID);
	const [vm, portfolioID, options, follows, billing] = await Promise.all([
		chosen.then((id) => loadHoldingsViewModel(event, q.get('range'), id)),
		chosen,
		listed,
		pilotFollowingByPortfolio(event),
		loadBillingContext(event)
	]);
	if (options) {
		vm.portfolios = options;
		vm.selectedPortfolio = portfolioID;
	}
	vm.followingPilot = pilotFollowingFor(follows, vm.selectedPortfolio) ?? null;
	vm.isPro = isPro(billing);
	vm.addPosition.portfolioID = portfolioID;
	vm.showAddPosition = q.get('add') === 'position';
	// The stock page's "Add to holdings" names the stock.
	const symbol = (q.get('symbol') ?? '').trim().toUpperCase();
	if (vm.showAddPosition && /^[A-Z0-9.:-]{1,20}$/.test(symbol)) vm.addPosition.symbol = symbol;
	return { vm };
};
