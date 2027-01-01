import type { RequestHandler } from './$types';
import { Feature } from '#lib/billing.js';
import { refuseWithoutFeature } from '#lib/server/guards.js';
import { loadStockEarningsTranscript } from '#lib/features/stock/fragments.server.js';

// GET /portfolio/{symbol}/earnings/transcript?date= — StockEarningsTranscript
// (r.With(requireEarningsText)). Answers the panel data for the transcript dialog.
export const GET: RequestHandler = async (event) => {
	await refuseWithoutFeature(event, Feature.EarningsText, 'Earnings');
	const vm = await loadStockEarningsTranscript(
		event,
		event.params.symbol,
		event.url.searchParams.get('date') ?? ''
	);
	return Response.json(vm);
};
