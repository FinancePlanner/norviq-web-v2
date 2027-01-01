import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
	PLANS_PATH,
	QUESTIONS_PATH,
	requiresPaywall,
	requiresQuestionnaire,
	resume
} from '#lib/server/onboarding.js';
import { recordFunnelStep } from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';
import { loadPaywallVM } from '#lib/features/auth-onboarding/onboarding/subscription.server.js';

// GET /onboarding/paywall (onboarding.go Paywall)
export const load: PageServerLoad = async (event) => {
	if (requiresQuestionnaire(event)) redirect(303, QUESTIONS_PATH);
	// A session that cannot be saved never knows, so the server is asked before sending anyone away.
	if (!requiresPaywall(event) && (await resume(event)) !== PLANS_PATH) redirect(303, '/onboarding');
	await recordFunnelStep(event, 'paywall');
	return { roomy: true, vm: await loadPaywallVM(event) };
};
