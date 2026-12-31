import type { Actions, PageServerLoad } from './$types';
import { redirectFinancialGoals } from '#lib/features/dashboard/goals/form.server.js';
import { emergencyPrice } from '#lib/features/dashboard/goals/plan-state.js';
import {
	createGoal,
	fullLimit,
	overviewOrNull,
	planCurrencies,
	planOrNull,
	portfoliosOrNull
} from '#lib/features/dashboard/goals/plan.server.js';

export const load: PageServerLoad = async (event) => {
	const [plan, overview, portfolios] = await Promise.all([
		planOrNull(event),
		overviewOrNull(event),
		portfoliosOrNull(event)
	]);
	const asked = event.url.searchParams.get('kind');
	return {
		kind: asked === 'debt' || asked === 'emergency' ? asked : ('goal' as const),
		currency: plan?.currency ?? null,
		currencies: planCurrencies(event, plan?.currency ?? ''),
		portfolios,
		parkedLimit: fullLimit(overview),
		emergencyPrice: emergencyPrice(plan),
		today: new Date().toISOString().slice(0, 10)
	};
};

export const actions = {
	create: async (event) => {
		const saved = await createGoal(event);
		return 'done' in saved ? redirectFinancialGoals(saved.done, '') : saved;
	}
} satisfies Actions;
