import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
	afterOnboardingPath,
	completeOnboarding,
	finishSkipped,
	markPaywallComplete,
	skipQuestionnaire
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';
import { requiresPaywall, requiresQuestionnaire } from '#lib/server/onboarding.js';
import { formValue } from '#lib/form-value.js';

// POST /onboarding/skip (onboarding.go Skip)
export const POST: RequestHandler = async (event) => {
	const form = await event.request.formData().catch(() => null);
	const step = formValue(form, 'step').trim();
	// redirect() throws, so each branch ends there.
	if (step === 'questions') {
		// Not from an old tab: the answers are in, or onboarding is over.
		if (requiresQuestionnaire(event)) {
			await skipQuestionnaire(event);
			if (!requiresPaywall(event)) {
				await finishSkipped(event);
				redirect(303, await afterOnboardingPath(event));
			}
		}
		redirect(303, '/onboarding/paywall');
	}
	if (step === 'import') redirect(303, '/onboarding/budget');
	if (step === 'paywall') {
		await markPaywallComplete(event);
		redirect(303, '/onboarding');
	}
	if (step === 'budget') {
		await markPaywallComplete(event);
		await completeOnboarding(event, 'skip_budget');
		redirect(303, '/onboarding/done');
	}
	redirect(303, '/onboarding');
};
