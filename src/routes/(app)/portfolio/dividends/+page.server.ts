import type { PageServerLoad } from './$types';
import {
	emptyDividendsViewModel,
	loadDividendsViewModel
} from '#lib/features/portfolio/analytics/subpages.server.js';

// GET /portfolio/dividends (handlers.PortfolioDividends).
export const load: PageServerLoad = async (event) => {
	const { isPro } = await event.parent();
	const vm = await loadDividendsViewModel(event);
	// A free account learns whether there is something behind the gate, never
	// the figures themselves.
	if (!isPro && vm.available)
		return { isPro, vm: { ...emptyDividendsViewModel(), available: true } };
	return { isPro, vm };
};
