import type { Actions, PageServerLoad } from './$types';
import {
	createGoal,
	fullLimit,
	goalsOrNull,
	overviewOrNull,
	planActions,
	planCurrencies,
	planOrNull,
	portfoliosOrNull,
	saveNumbers,
	toSavings
} from '#lib/features/dashboard/goals/plan.server.js';
import { currencyOptions } from '#lib/features/money/expenses/currencies.server.js';

export const load: PageServerLoad = async (event) => {
	const [plan, goals, overview, portfolios] = await Promise.all([
		planOrNull(event),
		goalsOrNull(event),
		overviewOrNull(event),
		portfoliosOrNull(event)
	]);
	return {
		plan,
		goals,
		portfolios,
		currencies: planCurrencies(event, plan?.currency),
		goalCurrencies: currencyOptions(event.locals.locale, plan?.currency ?? ''),
		/** Null without one, and when it is not known. */
		activeGoalLimit: overview && !overview.isPro ? (overview.activeGoalLimit ?? null) : null,
		parkedLimit: fullLimit(overview),
		today: new Date().toISOString().slice(0, 10)
	};
};

export const actions = {
	numbers: (event) => saveNumbers(event),
	create: (event) => createGoal(event),
	toSavings: (event) => toSavings(event),
	status: planActions.status,
	saveCost: planActions.saveCost,
	deleteCost: planActions.deleteCost
} satisfies Actions;
