import type { RequestHandler } from './$types';
import { loadHoldingsPoll } from '#lib/features/portfolio/holdings/holdings.server.js';
import { quoteRefreshStatusTime } from '#lib/features/portfolio/market.server.js';

// GET /portfolio/quotes — PortfolioHoldingsQuotes. The Holdings poll: the rows
// and the figures over them, or an error that leaves the page as it is.
export const GET: RequestHandler = async (event) => {
	const q = event.url.searchParams;
	const poll = await loadHoldingsPoll(event, q.get('range'), (q.get('portfolio') ?? '').trim());
	if (!poll) return new Response('Failed to refresh quotes', { status: 503 });
	return Response.json(
		{ ...poll, updatedAt: quoteRefreshStatusTime(new Date()) },
		{ headers: { 'cache-control': 'no-store' } }
	);
};
