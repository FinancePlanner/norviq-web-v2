import type { PageServerLoad } from './$types';
import { defaultPortfolioID } from '#lib/features/portfolio/holdings/hero-vm.js';
import {
	buildOnePageRows,
	loadHoldingsViewModel,
	loadPortfolioOptions,
	loadShareLink,
	ONE_PAGE_MAX_ROWS,
	shareScope
} from '#lib/features/portfolio/holdings/holdings.server.js';
import type { OnePageVM } from '#lib/features/portfolio/holdings/types.js';

// GET /portfolio/one-page — appHandler.PortfolioOnePage
export const load: PageServerLoad = async (event) => {
	// One portfolio, as on Holdings: the one in the address, else the default.
	const portfolioID =
		(event.url.searchParams.get('portfolio') ?? '').trim() ||
		defaultPortfolioID(await loadPortfolioOptions(event));
	const [holdings, share] = await Promise.all([
		loadHoldingsViewModel(event, '1M', portfolioID),
		loadShareLink(event, shareScope(portfolioID))
	]);
	const { rows, other } = buildOnePageRows(holdings.positions, ONE_PAGE_MAX_ROWS);
	const vm: OnePageVM = {
		portfolioID,
		totalValue: holdings.totalValue,
		heroSubtitle: holdings.heroSubtitle,
		trendLabel: holdings.trendLabel,
		rows,
		other,
		hasLoadError: holdings.hasLoadError,
		share
	};
	return { vm };
};
