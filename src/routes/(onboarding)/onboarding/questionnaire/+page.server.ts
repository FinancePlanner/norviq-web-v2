import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { setPostHogCaptureOnce } from '#lib/analytics/runtime.server.js';
import {
	isOffered,
	saveDisplayCurrency,
	startCurrency
} from '#lib/features/auth-onboarding/onboarding/currency.server.js';
import { FRICTIONS, isGoal, stepOf } from '#lib/features/auth-onboarding/onboarding/flow.js';
import {
	isQuestionnaireSkipped,
	markPaywallRequired,
	markQuestionnaireComplete,
	onboardingAnswersBody,
	recordFunnelStep,
	reopenSkipped,
	saveOnboardingAnswers,
	saveSessionCurrency
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';
import { planCurrencies } from '#lib/features/dashboard/goals/plan.server.js';
import { formValue } from '#lib/form-value.js';
import {
	OnboardingKey,
	QUESTIONS_PATH,
	requiresQuestionnaire,
	resume
} from '#lib/server/onboarding.js';

const GOAL_STEP = '/onboarding/questionnaire?step=goal';
const ABOUT_STEP = '/onboarding/questionnaire?step=about';

function goalInSession(locals: App.Locals) {
	const goal = locals.session.getString(OnboardingKey.QuestionnaireGoal);
	return isGoal(goal) ? goal : '';
}

export const load: PageServerLoad = async (event) => {
	const screen = stepOf(event.url);
	const goal = goalInSession(event.locals);
	// Not when a post is answered with its problem.
	const opened = event.request.method === 'GET';
	if (opened) {
		// A session that cannot be saved never knows, so the server is asked before sending anyone away.
		if (!requiresQuestionnaire(event) && (await resume(event)) !== QUESTIONS_PATH)
			redirect(303, '/onboarding');
		if (screen === 'about' && !goal) redirect(303, GOAL_STEP);
	}
	const [start] = await Promise.all([
		screen === 'about' ? startCurrency(event) : { currency: '', storedCurrency: '' },
		opened && recordFunnelStep(event, 'questionnaire')
	]);
	return {
		screen,
		goal,
		...start,
		currencies: start.currency ? planCurrencies(event, start.currency) : []
	};
};

export const actions: Actions = {
	// One action for all screens: a named one would take ?step= out of the address, and the page
	// that says what is missing would be the first screen.
	default: async (event) => {
		if (!requiresQuestionnaire(event) && !isQuestionnaireSkipped(event))
			redirect(303, '/onboarding');
		const step = stepOf(event.url);
		if (step === 'welcome') redirect(303, GOAL_STEP);
		const form = await event.request.formData().catch(() => null);

		if (step === 'goal') {
			const chosen = formValue(form, 'goal');
			if (!isGoal(chosen)) return fail(422, { problem: 'Choose one to go on.' });
			await reopenSkipped(event);
			await event.locals.session.set(OnboardingKey.QuestionnaireGoal, chosen);
			redirect(303, ABOUT_STEP);
		}

		const goal = goalInSession(event.locals);
		if (!goal) redirect(303, GOAL_STEP);
		await reopenSkipped(event);
		const ticked = form?.getAll('pain_points') ?? [];
		const frictions = FRICTIONS.filter((one) => ticked.includes(one));
		const asked = formValue(form, 'currency');
		const currency = isOffered(event, asked) ? asked : '';

		await saveSessionCurrency(event, currency);
		await Promise.all([
			// First write wins on the server.
			saveOnboardingAnswers(event, onboardingAnswersBody(goal, frictions)),
			currency &&
				currency !== formValue(form, 'stored_currency') &&
				saveDisplayCurrency(event, currency)
		]);
		await markQuestionnaireComplete(event);
		await markPaywallRequired(event);
		await setPostHogCaptureOnce(event.locals, 'onboarding_questionnaire_completed', {
			goal,
			pain_points: frictions.join(',')
		});
		redirect(303, '/onboarding/paywall');
	}
};
