import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadStockPage } from '#lib/features/stock/page.server.js';
import { oldStockTab } from '#lib/nav.js';

// GET /portfolio/{symbol}/{tab} — handlers.StockDetail. The gate of a whole tab
// is applied in loadStockPage. The address of a tab that is no more leads to the
// one that has it now, before any lock.
export const load: PageServerLoad = async (event) => {
	const { symbol, tab } = event.params;
	const moved = oldStockTab(tab);
	if (moved) {
		const page = `/portfolio/${encodeURIComponent(symbol)}${moved.tab && '/' + moved.tab}`;
		redirect(308, page + event.url.search + moved.hash);
	}
	return loadStockPage(event, tab, await event.parent());
};
