import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isProRequest } from '#lib/features/money/expenses/gates.server.js';
import {
	expensesPlannerURL,
	monthLabel,
	monthQueryString,
	parseExpensesMonth
} from '#lib/features/money/expenses/month.js';
import { loadPillarMonth } from '#lib/features/money/expenses/planner.server.js';
import { resolvePillarKey } from '#lib/features/money/pillars.js';

// GET /expenses/categories/{pillar}. A blank pillar 404s; any other key resolves
// (custom pillars are valid).
export const load: PageServerLoad = async (event) => {
	const def = resolvePillarKey(event.params.pillar);
	if (!def) error(404, 'Not found');
	const month = parseExpensesMonth(event.url.searchParams.get('month'));
	return {
		monthLabel: monthLabel(month),
		monthQuery: monthQueryString(month),
		backURL: expensesPlannerURL(month),
		...(await loadPillarMonth(event, month, def.key, isProRequest(event)))
	};
};
