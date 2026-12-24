import type { PageServerLoad } from './$types';
import {
	emptySectorGainsViewModel,
	loadSectorGainsViewModel
} from '#lib/features/portfolio/analytics/subpages.server.js';

// GET /portfolio/sector-gains (handlers.PortfolioSectorGains). Free users get
// the empty view model under the Pro overlay; Go skipped the fetch for them.
export const load: PageServerLoad = async (event) => {
	const { isPro } = await event.parent();
	return { vm: isPro ? await loadSectorGainsViewModel(event) : emptySectorGainsViewModel() };
};
