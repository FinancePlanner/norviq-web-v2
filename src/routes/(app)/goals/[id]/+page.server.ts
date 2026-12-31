import type { RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { parseUUID } from '#lib/features/dashboard/goals/form.server.js';
import { knowsMoney, planGoal } from '#lib/features/dashboard/goals/plan-state.js';
import {
	acceptSuggestion,
	goalOrNull,
	loggedOrNull,
	logMoney,
	noSuchGoal,
	planActions,
	planOrNull,
	portfoliosOrNull,
	progressOrNull,
	saveGoal,
	suggestionsOrNull,
	whatIf
} from '#lib/features/dashboard/goals/plan.server.js';
import { currencyOptions } from '#lib/features/money/expenses/currencies.server.js';

const goalID = (event: RequestEvent): string => parseUUID(event.params.id) ?? noSuchGoal(event);

export const load: PageServerLoad = async (event) => {
	const id = goalID(event);
	const [goal, plan, portfolios] = await Promise.all([
		goalOrNull(event, id),
		planOrNull(event),
		portfoliosOrNull(event)
	]);
	const active = goal?.status === 'active';
	// Savings and debts get their money from the plan. Without it the server would count on their
	// own monthly amount, which is 0, and call every one of them late.
	const projects =
		active &&
		((goal.kind ?? 'invest') === 'invest' ||
			(plan !== null && knowsMoney(plan) && planGoal(plan, id) !== null));
	const [progress, suggestions, logged] = await Promise.all([
		// What is saved so far does not depend on the plan.
		active ? progressOrNull(event, id) : null,
		projects ? suggestionsOrNull(event, id) : null,
		active ? loggedOrNull(event, id) : null
	]);
	return {
		id,
		/** Null when it could not be loaded. */
		goal,
		plan,
		portfolios,
		/** Whether the course and the suggestions can be shown. */
		projects,
		progress,
		suggestions,
		logged,
		currencies: currencyOptions(
			event.locals.locale,
			plan?.currency ?? '',
			goal?.baseCurrency ?? ''
		),
		today: new Date().toISOString().slice(0, 10),
		notice: event.url.searchParams.get('notice') ?? ''
	};
};

export const actions = {
	save: (event) => saveGoal(event, goalID(event)),
	log: (event) => logMoney(event, goalID(event)),
	status: planActions.status,
	whatIf: (event) => whatIf(event, goalID(event)),
	accept: (event) => acceptSuggestion(event, goalID(event))
} satisfies Actions;
