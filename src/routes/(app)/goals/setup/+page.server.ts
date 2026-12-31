import type { Actions, PageServerLoad } from './$types';
import { planActions, planOrNull, saveNumbers } from '#lib/features/dashboard/goals/plan.server.js';
import { currencyOptions } from '#lib/features/money/expenses/currencies.server.js';

export const load: PageServerLoad = async (event) => {
	const plan = await planOrNull(event);
	return { plan, currencies: currencyOptions(event.locals.locale, plan?.currency ?? '') };
};

export const actions = {
	numbers: (event) => saveNumbers(event),
	saveCost: planActions.saveCost,
	deleteCost: planActions.deleteCost
} satisfies Actions;
