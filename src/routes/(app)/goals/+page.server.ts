import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { parseUUID } from '#lib/features/dashboard/goals/form.server.js';
import { earningInterest } from '#lib/features/dashboard/goals/plan-state.js';
import {
	overviewOrNull,
	planActions,
	planOrNull,
	shownNotice,
	shownProblem
} from '#lib/features/dashboard/goals/plan.server.js';

// Free for everyone up to the limit of active goals, so no requireFeature here.
export const load: PageServerLoad = async (event) => {
	const query = event.url.searchParams;
	const goal = parseUUID(query.get('goal'));
	if (goal) redirect(303, `/goals/${goal}`);

	const [plan, overview] = await Promise.all([planOrNull(event), overviewOrNull(event)]);
	return {
		plan,
		/** Null without a limit, and when it could not be loaded: isPro is null then too. */
		activeGoalLimit: overview?.activeGoalLimit ?? null,
		isPro: overview?.isPro ?? null,
		/** The active savings goals with interest, null when they could not be loaded. */
		earning: earningInterest(overview && (overview.items ?? []).map((item) => item.goal)),
		notice: shownNotice(query),
		problem: shownProblem(query)
	};
};

export const actions = planActions;
