import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { HOLDINGS_WAYS } from '#lib/features/auth-onboarding/onboarding/flow.js';
import {
	guardInProgress,
	leaveStepOut,
	recordFunnelStep
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';
import { formValue } from '#lib/form-value.js';

export const load: PageServerLoad = async (event) => {
	if (event.request.method !== 'GET') return;
	await guardInProgress(event);
	await recordFunnelStep(event, 'import');
};

export const actions: Actions = {
	default: async (event) => {
		const form = await event.request.formData().catch(() => null);
		const way = HOLDINGS_WAYS.find((one) => one === formValue(form, 'way'));
		if (!way) return fail(422, { problem: 'Choose one to go on.' });
		if (way === 'later') return leaveStepOut(event, 'import');
		redirect(303, `/onboarding/import/${way}`);
	}
};
