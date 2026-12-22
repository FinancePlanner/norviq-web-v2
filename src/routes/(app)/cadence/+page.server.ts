import type { PageServerLoad } from './$types';
import { loadCadenceZones } from '#lib/features/cadence/zones/load.server.js';
import { parseScope } from '#lib/features/cadence/zones/model.js';

// The Cadence zones list. The scope is a query parameter, so the switch is a
// plain link; the list streams behind a skeleton and never errors the page.
export const load: PageServerLoad = (event) => {
	const scope = parseScope(event.url.searchParams.get('scope'));
	return { scope, zones: loadCadenceZones(event, scope) };
};
