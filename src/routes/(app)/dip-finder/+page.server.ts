import type { PageServerLoad } from './$types';
import { loadDips } from '#lib/features/dips/load.server.js';
import { parseScope } from '#lib/features/dips/model.js';

// The list streams behind a skeleton and never errors the page. `?ref=` only
// sorts, so the page reads it itself.
export const load: PageServerLoad = (event) => {
	const scope = parseScope(event.url.searchParams.get('scope'));
	return { scope, dips: loadDips(event, scope) };
};
