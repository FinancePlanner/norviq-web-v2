import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadStockDetailQuote } from '#lib/features/stock/fragments.server.js';

// GET /portfolio/{symbol}/quote — StockDetailQuote. Go answered the hero quote
// row and the "Updated" line as out-of-band fragments; this answers their data.
// `?portfolio=` names the holding's portfolio, as in the address of the page.
export const GET: RequestHandler = async (event) => {
	if (event.params.symbol.trim() === '') return new Response('Symbol is required', { status: 400 });
	const vm = await loadStockDetailQuote(
		event,
		event.params.symbol,
		event.url.searchParams.get('portfolio')
	);
	if (!vm) error(404, 'Not Found');
	return Response.json(vm, { headers: { 'cache-control': 'no-store' } });
};
