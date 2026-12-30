import type { PageServerLoad } from './$types';
import { loadComparisonPage } from '#lib/features/public/comparison/comparison.server.js';

export const load: PageServerLoad = (event) => loadComparisonPage(event);
