import type { PageServerLoad } from './$types';
import { loadCadenceZones } from '#lib/features/cadence/zones/load.server.js';
import { loadMarketMood } from '#lib/features/insights/markets/mood/load.server.js';
import { parseSymbols } from '#lib/features/cadence/share/model.js';
import { parseScope } from '#lib/features/cadence/zones/model.js';

// The Cadence zones list. The scope is a query parameter, so the switch is a
// plain link; the list streams behind a skeleton and never errors the page.
export const load: PageServerLoad = (event) => {
	const scope = parseScope(event.url.searchParams.get('scope'));
	const pick = parseSymbols(event.url.searchParams.get('pick'));
	return { scope, pick, zones: loadCadenceZones(event, scope), mood: loadMarketMood(event) };
};
