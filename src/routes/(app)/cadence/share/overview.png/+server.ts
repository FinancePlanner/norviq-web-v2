import type { RequestHandler } from './$types';
import { cadenceShareImage } from '#lib/features/cadence/share/image.server.js';
import { parseSymbols } from '#lib/features/cadence/share/model.js';

// GET /cadence/share/overview.png?symbols=&shape=&lang=: the set on one image.
export const GET: RequestHandler = (event) => {
	const symbols = parseSymbols(event.url.searchParams.get('symbols'));
	if (symbols.length === 0)
		return new Response('Bad Request', { status: 400, headers: { 'cache-control': 'no-store' } });
	return cadenceShareImage(event, '/v1/cadence/share/overview', { symbols: symbols.join(',') });
};
