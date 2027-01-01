import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
	afterOnboardingPath,
	completeOnboarding
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';

// POST /onboarding/complete (onboarding.go Complete)
export const POST: RequestHandler = async (event) => {
	await completeOnboarding(event, 'complete');
	redirect(303, await afterOnboardingPath(event));
};
