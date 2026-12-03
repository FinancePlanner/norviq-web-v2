import type { PageServerLoad } from './$types';
import { loadTodayGuided, loadTodayViewModel } from '#lib/features/dashboard/today/load.server.js';

// GET /dashboard: Today (DS 2.0 P4.1). The onboarding progress is read once:
// it builds the guided card and feeds the view model's setup rule, which
// treats a failed read as unknown.
export const load: PageServerLoad = async (event) => {
	const guided = loadTodayGuided(event);
	const [vm, { card: guidedStart }] = await Promise.all([
		loadTodayViewModel(event, new Date(), guided),
		guided
	]);
	return { vm, guidedStart };
};
