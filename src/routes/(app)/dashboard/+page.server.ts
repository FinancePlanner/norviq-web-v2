import type { PageServerLoad } from './$types';
import { loadGuidedCard } from '#lib/features/auth-onboarding/guided-start/guided.server.js';
import { loadTodayViewModel } from '#lib/features/dashboard/today/load.server.js';

// GET /dashboard: Today (DS 2.0 P4.1). The guided card is loaded once and
// shared with the view model, which reads its progress for the setup rule.
export const load: PageServerLoad = async (event) => {
	const guided = loadGuidedCard(event);
	const [vm, guidedStart] = await Promise.all([
		loadTodayViewModel(event, new Date(), guided),
		guided
	]);
	return { vm, guidedStart };
};
