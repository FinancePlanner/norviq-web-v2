import type { PageServerLoad } from './$types';
import { aiConsentReturnPath, hasAIConsent } from '#lib/features/dashboard/ai-consent.server.js';
import { loadAssistantPage } from '#lib/features/dashboard/assistant/assistant.server.js';

// GET /assistant (handlers.Assistant), behind RequireAIConsent. No Q route has a
// plan gate: every account gets free requests each month, and the API counts them.
export const load: PageServerLoad = async (event) => {
	if (!(await hasAIConsent(event))) {
		return { aiConsentRequired: true as const, next: aiConsentReturnPath(event) };
	}
	return { aiConsentRequired: false as const, vm: await loadAssistantPage(event) };
};
