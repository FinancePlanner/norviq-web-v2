import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import {
	financialGoalInputFromForm,
	noteGuidedAction,
	parseBoundedFloat,
	parseUUID,
	portfolioAPIErrorMessage,
	redirectFinancialGoals
} from '#lib/features/dashboard/goals/form.server.js';
import { loadPlan, planActions, signInAgain } from '#lib/features/dashboard/goals/plan.server.js';
import type {
	PlanningGoalAdjustmentDraft,
	PlanningGoalOverview,
	PlanningGoalWhatIfRequest,
	PlanningGoalWhatIfResponse
} from '#lib/features/dashboard/goals/types.js';
import { formValue } from '#lib/form-value.js';

// Free for everyone up to the limit of active goals, so no requireFeature here.
export const load: PageServerLoad = async (event) => {
	const query = event.url.searchParams;
	const goal = parseUUID(query.get('goal'));
	if (goal) redirect(303, `/goals/${goal}`);

	const [plan, overview] = await Promise.all([
		loadPlan(event).catch((err: unknown) => {
			if (isAPIError(err) && err.status === 401) signInAgain(event);
			return null;
		}),
		apiJSON<PlanningGoalOverview>(event, 'GET', '/v1/financial-goals/overview').catch(() => null)
	]);
	return {
		plan,
		/** Null without a limit, and when it could not be loaded: isPro is null then too. */
		activeGoalLimit: overview?.activeGoalLimit ?? null,
		isPro: overview?.isPro ?? null,
		// Other endpoints redirect here with one of these.
		notice: query.get('notice') ?? '',
		error: query.get('error') ?? ''
	};
};

export const actions = {
	...planActions,

	// POST /goals → FinancialGoalCreate
	create: async (event) => {
		const form = await event.request.formData();
		const parsed = financialGoalInputFromForm(form);
		if (!('input' in parsed)) redirectFinancialGoals('', parsed.message);
		try {
			await apiJSON(event, 'POST', '/v1/financial-goals', parsed.input);
		} catch (err) {
			redirectFinancialGoals(
				'',
				portfolioAPIErrorMessage(err, 'Could not create the financial goal.')
			);
		}
		await noteGuidedAction(event, 'set_goal');
		redirectFinancialGoals('Financial goal created.', '');
	},

	// POST /goals/{id}/what-if → FinancialGoalWhatIf. Go answered with the
	// WhatIfResult fragment (hx-target="#what-if-result"); here the action
	// returns the response and the page renders the same fragment. Go's error
	// branches were plain-text non-2xx responses, which htmx does not swap, so
	// a failure leaves #what-if-result as it was.
	whatIf: async (event) => {
		const form = await event.request.formData();
		const id = parseUUID(formValue(form, 'goalId'));
		if (!id) return fail(400, { whatIfError: 'Invalid financial goal' });
		const contribution = parseBoundedFloat(form.get('monthlyContribution'), 0, 1_000_000_000);
		if (contribution === null)
			return fail(400, { whatIfError: 'Enter a valid monthly contribution' });
		const annualReturn = parseBoundedFloat(form.get('expectedAnnualReturn'), -50, 50);
		if (annualReturn === null) return fail(400, { whatIfError: 'Enter a valid annual return' });
		const request: PlanningGoalWhatIfRequest = {
			monthlyContribution: contribution,
			expectedAnnualReturn: annualReturn / 100
		};
		try {
			const whatIf = await apiJSON<PlanningGoalWhatIfResponse>(
				event,
				'POST',
				`/v1/financial-goals/${encodeURIComponent(id)}/what-if`,
				request
			);
			return { whatIf, whatIfGoalId: id };
		} catch (err) {
			return fail(502, {
				whatIfError: portfolioAPIErrorMessage(err, 'Could not calculate the scenario.')
			});
		}
	},

	// POST /goals/{id}/suggestions/{suggestionID}/accept → FinancialGoalSuggestionAccept
	accept: async (event) => {
		const form = await event.request.formData();
		const goalID = parseUUID(formValue(form, 'goalId'));
		const suggestionID = parseUUID(formValue(form, 'suggestionId'));
		if (!goalID || !suggestionID) error(400, 'Invalid adjustment');
		const path = `/v1/financial-goals/${encodeURIComponent(goalID)}/suggestions/${encodeURIComponent(suggestionID)}/accept`;
		try {
			await apiJSON<PlanningGoalAdjustmentDraft>(event, 'POST', path, {});
		} catch (err) {
			redirectFinancialGoals(
				'',
				portfolioAPIErrorMessage(err, 'Could not prepare the adjustment draft.')
			);
		}
		redirectFinancialGoals(
			'Review draft created. No budget or portfolio changes were applied.',
			''
		);
	}
} satisfies Actions;
