import type { PageServerLoad } from './$types';
import { loadShareSet } from '#lib/features/cadence/share/load.server.js';
import { parseSymbols } from '#lib/features/cadence/share/model.js';

// The posts of the picked stocks. They stream behind a skeleton: naming a
// company the server has not seen yet can take a few seconds.
export const load: PageServerLoad = (event) => {
	const symbols = parseSymbols(event.url.searchParams.get('symbols'));
	return { symbols, share: loadShareSet(event, symbols, event.locals.locale) };
};
