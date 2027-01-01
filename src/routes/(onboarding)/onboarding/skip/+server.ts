import { redirect, type RequestHandler } from '@sveltejs/kit';
import { setPostHogCaptureOnce } from '#lib/analytics/runtime.server.js';
import {
	afterOnboardingPath,
	finishSkipped,
	markOnboardingComplete,
	markPaywallComplete,
	recordFunnelComplete,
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
	if (step === 'budget' || step === 'all') {
		await markPaywallComplete(event);
		await recordFunnelComplete(event);
		await markOnboardingComplete(event);
		await setPostHogCaptureOnce(event.locals, 'onboarding_completed', { via: 'skip_' + step });
		redirect(303, '/onboarding/done');
	}
	redirect(303, '/onboarding/import');
};
