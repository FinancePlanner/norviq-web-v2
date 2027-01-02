import type { PageServerLoad } from './$types';
import { config } from '#lib/server/env.js';

// GET /goals-spreadsheet: the empty goals spreadsheet, for everyone.
export const load: PageServerLoad = ({ url }) => ({
	publicBase: config().publicBaseURL,
	path: url.pathname
});
