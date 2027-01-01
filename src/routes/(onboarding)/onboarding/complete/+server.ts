import { redirect, type RequestHandler } from '@sveltejs/kit';
import { NEXT_PATHS } from '#lib/features/auth-onboarding/onboarding/flow.js';
import {
	afterOnboardingPath,
	completeOnboarding
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';

// POST /onboarding/complete (onboarding.go Complete). `to` is one of the links of the last page.
// A page set aside comes before it.
export const POST: RequestHandler = async (event) => {
	const asked = (await event.request.formData().catch(() => null))?.get('to');
	await completeOnboarding(event, 'complete');
	const to = Object.values(NEXT_PATHS).find((path) => path === asked);
	redirect(303, await afterOnboardingPath(event, to));
};
