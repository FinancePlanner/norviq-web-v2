import type { RequestHandler } from './$types';
import type { components } from '#lib/api/schema.js';
import { renderCadenceCard } from '#lib/features/stock/cadence/card.server.js';
import { loadCadenceDetail } from '#lib/features/stock/cadence/load.server.js';
import { cadenceTabModel } from '#lib/features/stock/cadence/model.js';
import { apiJSON, isAPIError } from '#lib/server/api.js';

// GET /portfolio/{symbol}/cadence/card.png: the Cadence share card. The
// reading is the signed-in user's own (plan, bull-range guard), so the card is
// drawn from a detail fetched with their session, never from numbers the
// client sends, and it is never cached or public. Always the monthly reading,
// which every plan includes.
export const GET: RequestHandler = async (event) => {
	// hooks.server.ts redirects a signed-out (app) request to /login. The
	// client fetches this as an image, so answer 401 here too rather than rely
	// on a redirect that ends in an HTML page.
	if (!event.locals.session?.auth) return new Response('Unauthorized', { status: 401 });
	const symbol = event.params.symbol.trim().toUpperCase();
	if (!/^[A-Z0-9.\-^=]{1,20}$/.test(symbol)) return new Response('Not Found', { status: 404 });

	let detail;
	try {
		detail = await loadCadenceDetail(event, symbol);
	} catch (err) {
		if (isAPIError(err) && err.unauthorized) return new Response('Unauthorized', { status: 401 });
		console.warn('cadence card: detail fetch failed', symbol, isAPIError(err) ? err.status : err);
		return new Response('Cadence is unavailable', { status: 502 });
	}
	const model = cadenceTabModel(detail, 'M');
	// Not enough history (or an unknown zone) has nothing to share, as on iOS.
	if (!model.shareable) return new Response('No Cadence reading', { status: 404 });

	// The listing currency, as the stock page reads it. Unknown prints plain numbers.
	let currency = '';
	try {
		const profile = await apiJSON<components['schemas']['CompanyProfileResponse'] | undefined>(
			event,
			'GET',
			`/v1/market/profile/${encodeURIComponent(symbol)}`
		);
		currency = profile?.currency ?? '';
	} catch {
		/* no profile: plain numbers */
	}

	const png = await renderCadenceCard(model, currency);
	return new Response(png as Uint8Array<ArrayBuffer>, {
		headers: {
			'content-type': 'image/png',
			'cache-control': 'private, no-store',
			'content-disposition': `inline; filename="norviq-cadence-${symbol.toLowerCase()}.png"`
		}
	});
};
