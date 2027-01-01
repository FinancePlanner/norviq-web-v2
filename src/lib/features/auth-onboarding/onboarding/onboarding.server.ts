// Port of norviq-web internal/handlers/onboarding.go (funnel guard, funnel
// recording, session marks) and internal/session/onboarding.go.
import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { setPostHogCaptureOnce } from '#lib/analytics/runtime.server.js';
import { apiJSON } from '#lib/server/api.js';
import { portfolioListIdOrEmpty } from '#lib/features/portfolio/import/brokers.js';
import {
	OnboardingKey,
	PLANS_PATH,
	QUESTIONS_PATH,
	funnelPath,
	isOnboardingPage,
	readAnswers,
	requiresQuestionnaire,
	resume,
	resumeStep,
	safeNextPath
} from '#lib/server/onboarding.js';
import { firstStepPath } from './flow.js';

// handlers onboardingCallTimeout: no funnel call is worth hanging a page for.
export const CALL_TIMEOUT_MS = 3000;

export interface OnboardingProgress {
	funnelStep?: string | null;
	funnelCompletedAt?: string | null;
	addHoldingCompleted?: boolean;
	setBudgetCompleted?: boolean;
	setGoalCompleted?: boolean;
	guidedStartDismissedAt?: string | null;
	/** Guided-start step ids in display order, derived from the onboarding goal. */
	guidedStartOrder?: string[] | null;
}

export interface OnboardingProgressPatch {
	funnelStep?: string;
	funnelCompleted?: boolean;
	guidedStartDismissed?: boolean;
	displayCurrency?: string;
}

export async function getOnboardingProgress(
	event: RequestEvent
): Promise<OnboardingProgress | null> {
	try {
		return await apiJSON<OnboardingProgress>(event, 'GET', '/v1/onboarding', undefined, {
			signal: AbortSignal.timeout(CALL_TIMEOUT_MS)
		});
	} catch (err) {
		console.warn('guided start: read progress', err);
		return null;
	}
}

/** api.PatchOnboardingProgress with the 3s budget; throws on failure. */
export function patchOnboardingProgress(event: RequestEvent, patch: OnboardingProgressPatch) {
	return apiJSON<OnboardingProgress>(event, 'PATCH', '/v1/onboarding', patch, {
		signal: AbortSignal.timeout(CALL_TIMEOUT_MS)
	});
}

/** recordFunnelStep: best-effort; a failed write costs a resume, not the page. */
export async function recordFunnelStep(event: RequestEvent, step: string): Promise<void> {
	try {
		await patchOnboardingProgress(event, { funnelStep: step });
	} catch (err) {
		console.warn('onboarding: record funnel step', step, err);
	}
}

/** Best-effort too. Returns whether the server took it. */
async function recordFunnelComplete(event: RequestEvent): Promise<boolean> {
	try {
		await patchOnboardingProgress(event, { funnelCompleted: true });
		return true;
	} catch (err) {
		console.warn('onboarding: record funnel completion', err);
		return false;
	}
}

// --- session marks (internal/session/onboarding.go) -------------------------

const flags = (event: RequestEvent) => event.locals.session.data.flags;

async function markOnboardingComplete(event: RequestEvent) {
	await event.locals.session.set(OnboardingKey.Complete, true);
}

/** Onboarding is over, which is said once. Returns whether the next request will know. */
export async function completeOnboarding(event: RequestEvent, via: string): Promise<boolean> {
	const { session } = event.locals;
	if (isOnboardingComplete(event)) {
		if (session.get(OnboardingKey.EndUnrecorded) && (await recordFunnelComplete(event)))
			await session.remove(OnboardingKey.EndUnrecorded);
		return true;
	}
	const recorded = await recordFunnelComplete(event);
	if (!recorded) flags(event)[OnboardingKey.EndUnrecorded] = true;
	await markOnboardingComplete(event);
	await setPostHogCaptureOnce(event.locals, 'onboarding_completed', { via });
	return recorded || session.canSave;
}

export function isOnboardingComplete(event: RequestEvent): boolean {
	return !!event.locals.session.get(OnboardingKey.Complete);
}

export async function markQuestionnaireComplete(event: RequestEvent) {
	flags(event)[OnboardingKey.QuestionnaireComplete] = true;
	flags(event)[OnboardingKey.QuestionnaireRequired] = false;
	await event.locals.session.save();
}

export const isQuestionnaireSkipped = (event: RequestEvent) =>
	!!event.locals.session.get(OnboardingKey.QuestionnaireSkipped);

/** The questions are over without an answer. Free or Pro still follows. */
export async function skipQuestionnaire(event: RequestEvent) {
	flags(event)[OnboardingKey.QuestionnaireSkipped] = true;
	await markQuestionnaireComplete(event);
	await markPaywallRequired(event);
}

/**
 * Someone who skipped and then answers, in another tab, gets the questions back. Otherwise the
 * answer would stay in the session and never reach the server.
 */
export async function reopenSkipped(event: RequestEvent) {
	if (!isQuestionnaireSkipped(event)) return;
	delete flags(event)[OnboardingKey.QuestionnaireSkipped];
	flags(event)[OnboardingKey.QuestionnaireComplete] = false;
	flags(event)[OnboardingKey.QuestionnaireRequired] = true;
	await event.locals.session.save();
}

/** After Free or Pro: whoever skipped the questions is done. Returns whether that was so. */
export async function finishSkipped(event: RequestEvent): Promise<boolean> {
	if (!isQuestionnaireSkipped(event)) return false;
	delete flags(event)[OnboardingKey.QuestionnaireSkipped];
	await completeOnboarding(event, 'skip_questions');
	return true;
}

/** Free or Pro is next, unless it was already passed, in another tab say. */
export async function markPaywallRequired(event: RequestEvent) {
	if (event.locals.session.get(OnboardingKey.PaywallComplete)) return;
	flags(event)[OnboardingKey.PaywallRequired] = true;
	flags(event)[OnboardingKey.PaywallComplete] = false;
	await event.locals.session.save();
}

export async function markPaywallComplete(event: RequestEvent) {
	flags(event)[OnboardingKey.PaywallComplete] = true;
	flags(event)[OnboardingKey.PaywallRequired] = false;
	await event.locals.session.save();
}

export async function saveSessionCurrency(event: RequestEvent, currency: string) {
	if (currency) await event.locals.session.set(OnboardingKey.Currency, currency);
}

/** The questionnaire answers as PUT /v1/onboarding/answers takes them. */
export interface OnboardingAnswers {
	goal?: string;
	painPoints: string[];
}

/** Trimmed, non-empty, de-duplicated, in the order given. */
const cleanList = (values: readonly string[]) => [
	...new Set(values.map((v) => v.trim()).filter(Boolean))
];

export function onboardingAnswersBody(
	goal: string,
	painPoints: readonly string[]
): OnboardingAnswers {
	const body: OnboardingAnswers = { painPoints: cleanList(painPoints) };
	const g = goal.trim();
	if (g) body.goal = g;
	return body;
}

export const hasOnboardingAnswers = (a: OnboardingAnswers) => !!a.goal || a.painPoints.length > 0;

/**
 * Stores the questionnaire answers on the account. The questionnaire runs
 * right after sign-up, so this is the first write; the server keeps the first
 * write and ignores later ones, so a questionnaire shown again to an existing
 * account never overwrites its answers. `replace` is never sent from here.
 * Best-effort with the funnel's 3s budget: a failed write costs the guided
 * start its goal-based order, not the page. Returns whether the server took it.
 */
export async function saveOnboardingAnswers(
	event: RequestEvent,
	answers: OnboardingAnswers
): Promise<boolean> {
	if (!hasOnboardingAnswers(answers)) return false;
	try {
		await apiJSON(event, 'PUT', '/v1/onboarding/answers', answers, {
			signal: AbortSignal.timeout(CALL_TIMEOUT_MS)
		});
		return true;
	} catch (err) {
		console.warn('onboarding: save questionnaire answers', err);
		return false;
	}
}

// --- funnel guard ------------------------------------------------------------

/** The page that sign-in set aside for onboarding, '' without one. */
export function pageSetAside({ locals }: RequestEvent): string {
	const next = safeNextPath(locals.session.getString(OnboardingKey.PendingNext));
	// An older session may hold an onboarding page. If this one cannot be saved, it would come back
	// here forever.
	if (!next || isOnboardingPage(next)) return '';
	// Signed-out visits to Today leave it here. It is where onboarding ends anyway.
	return next.split(/[?#]/)[0] === '/dashboard' ? '' : next;
}

/** Where onboarding leads: the page set aside, once, and `to` without one. */
export async function afterOnboardingPath(event: RequestEvent, to = '/dashboard'): Promise<string> {
	const { session } = event.locals;
	const next = pageSetAside(event) || to;
	if (session.get(OnboardingKey.PendingNext)) await session.remove(OnboardingKey.PendingNext);
	return next;
}

/** The answer to the first question, also when it was given on another device. */
export async function chosenGoal(event: RequestEvent): Promise<string | undefined> {
	const goal = event.locals.session.getString(OnboardingKey.QuestionnaireGoal);
	// '' when the answers were read and had none.
	if (goal !== undefined) return goal || undefined;
	const answers = await readAnswers(event);
	return answers && answers !== 'none' ? answers.goal : undefined;
}

/** After Free or Pro: where the first answer leads. */
export async function afterPlansPath(event: RequestEvent): Promise<string> {
	if (isOnboardingComplete(event)) return afterOnboardingPath(event);
	// Answers that are still open in another tab.
	if (requiresQuestionnaire(event)) return QUESTIONS_PATH;
	if (await finishSkipped(event)) return afterOnboardingPath(event);
	const path = firstStepPath(await chosenGoal(event));
	if (path !== '/goals/setup') return path;
	// A page of the app: it opens only for someone who is finished.
	const kept = await completeOnboarding(event, 'goals');
	return kept ? afterOnboardingPath(event, path) : '/onboarding/done';
}

/** What /onboarding answers. */
export async function onboardingPath(event: RequestEvent): Promise<string> {
	const { step, needs } = await resumeStep(event);
	if (!needs) return afterOnboardingPath(event);
	const path = funnelPath(event, step);
	if (path !== '/onboarding') return path;
	const { session } = event.locals;
	// The session does not know either, or it cannot remember what follows.
	if (step === null && !(session.canSave && session.get(OnboardingKey.PaywallComplete)))
		error(503, 'Norviq is unavailable right now. Try again shortly.');
	return afterPlansPath(event);
}

/** For a first step: sends on who has the questions or Free or Pro open, or is finished. */
export async function guardInProgress(event: RequestEvent): Promise<void> {
	const path = await resume(event);
	if (!path) redirect(303, await afterOnboardingPath(event));
	if (path === QUESTIONS_PATH || path === PLANS_PATH) redirect(303, path);
}

/** A first step left for later. */
export async function leaveStepOut(event: RequestEvent, step: 'import' | 'budget') {
	await markPaywallComplete(event);
	await completeOnboarding(event, 'skip_' + step);
	redirect(303, '/onboarding/done');
}

export const HOLDINGS_RESULT = '/onboarding/done?from=holdings';

/**
 * Holdings were saved. In onboarding that is the end of it, and this gives its last page. Null for
 * someone who was finished before.
 */
export async function finishWithHoldings(event: RequestEvent): Promise<string | null> {
	if ((await resume(event)) === null) return null;
	await completeOnboarding(event, 'import');
	return HOLDINGS_RESULT;
}

/** After an import: the end of onboarding. Once onboarded, a file leads to the portfolio, and what was typed to Settings → Integrations. */
export async function afterImportPath(
	event: RequestEvent,
	source: 'csv' | 'manual',
	portfolioListId?: string
): Promise<string> {
	const result = await finishWithHoldings(event);
	if (result) return result;
	if (source === 'manual') return '/settings/integrations?import=manual';
	const id = portfolioListIdOrEmpty(portfolioListId);
	return id ? '/portfolio?portfolio=' + encodeURIComponent(id) : '/portfolio';
}
