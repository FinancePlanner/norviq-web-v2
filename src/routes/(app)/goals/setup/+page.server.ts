import type { Actions, PageServerLoad } from './$types';
import {
	planActions,
	planCurrencies,
	planOrNull,
	saveNumbers
} from '#lib/features/dashboard/goals/plan.server.js';

export const load: PageServerLoad = async (event) => {
	const plan = await planOrNull(event);
	return { plan, currencies: planCurrencies(event, plan?.currency) };
};

export const actions = {
	numbers: (event) => saveNumbers(event),
	saveCost: planActions.saveCost,
	deleteCost: planActions.deleteCost
} satisfies Actions;
