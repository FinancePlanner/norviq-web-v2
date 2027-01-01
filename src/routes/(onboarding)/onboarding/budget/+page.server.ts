import { isRedirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	answerBudget,
	budgetCurrency,
	showExisting
} from '#lib/features/auth-onboarding/onboarding/budget.server.js';
import type { BudgetStep } from '#lib/features/auth-onboarding/onboarding/budget.js';
import {
	guardInProgress,
	recordFunnelStep
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';

const stepIn = ({ url }: Pick<RequestEvent, 'url'>): BudgetStep =>
	url.searchParams.get('step') === 'split' ? 'split' : 'pay';

export const load: PageServerLoad = async (event) => {
	const step = stepIn(event);
	// An answer to a post brings its own.
	if (event.request.method !== 'GET') return { screen: step, currency: '' };
	await guardInProgress(event);
	// When it cannot be looked up, the answer to the form says so.
	const existing = showExisting(event).catch((err: unknown) => {
		if (isRedirect(err)) throw err;
		console.warn('onboarding: look up the budget', err);
	});
	const [currency] = await Promise.all([
		budgetCurrency(event),
		existing,
		step === 'pay' && recordFunnelStep(event, 'budget')
	]);
	return { screen: step, currency };
};

export const actions: Actions = {
	// One action for both screens: a named one would take ?step= out of the address.
	default: async (event) =>
		answerBudget(event, stepIn(event), await event.request.formData().catch(() => null))
};
