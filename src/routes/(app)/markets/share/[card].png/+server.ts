import type { RequestHandler } from './$types';
import { urlLang } from '#lib/features/public/brief/brief.server.js';
import { whitelisted } from '#lib/features/public/brief/exports.server.js';
import { COMPARISON_CARD, isMarketShareCard } from '#lib/features/insights/markets/share.js';
import { apiFetch } from '#lib/server/api.js';

const UPSTREAM_TIMEOUT = 25_000;

const plain = (status: number, text: string) =>
	new Response(text, { status, headers: { 'cache-control': 'no-store' } });

// What the backend says about a comparison it refuses: only the symbol goes on.
async function refusedSymbol(upstream: Response): Promise<string> {
	const body = (await upstream.json().catch(() => null)) as {
		details?: { symbol?: unknown };
	} | null;
	return typeof body?.details?.symbol === 'string' ? body.details.symbol : '';
}

// GET /markets/share/{mood|heatmap|movers}.png?lang= and
// /markets/share/comparison.png?symbols=&lang=: a Markets card as an image. The
// backend draws it, because drawing would exceed the Worker's CPU limit; this
// passes it on with the caller's session.
export const GET: RequestHandler = async (event) => {
	const { card } = event.params;
	const comparison = card === COMPARISON_CARD;
	if (!comparison && !isMarketShareCard(card)) return plain(404, 'Not Found');
	// hooks.server.ts redirects a signed-out request to /login. The client
	// fetches this as an image, so answer 401 here too.
	if (!event.locals.session?.auth) return plain(401, 'Unauthorized');

	const known = event.request.headers.get('if-none-match');
	let upstream: Response;
	try {
		upstream = await apiFetch(event, 'GET', `/v1/market/share/${card}`, null, {
			query: {
				lang: urlLang(event.url),
				...(comparison ? { symbols: event.url.searchParams.get('symbols') ?? '' } : {})
			},
			headers: { Accept: 'image/png', ...(known ? { 'If-None-Match': known } : {}) },
			signal: AbortSignal.timeout(UPSTREAM_TIMEOUT)
		});
	} catch (err) {
		console.warn('market share image', card, err);
		return plain(502, 'The image is unavailable');
	}
	if (upstream.status === 200 || upstream.status === 304) return whitelisted(upstream);
	if (comparison && upstream.status === 422)
		return Response.json(
			{ symbol: await refusedSymbol(upstream) },
			{ status: 422, headers: { 'cache-control': 'no-store' } }
		);
	await upstream.body?.cancel().catch(() => {});
	if (upstream.status === 401 || upstream.status === 404)
		return plain(upstream.status, 'No image to share');
	console.warn('market share image', card, upstream.status);
	return plain(502, 'The image is unavailable');
};
