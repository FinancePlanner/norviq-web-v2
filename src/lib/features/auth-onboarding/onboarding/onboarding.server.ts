// Port of norviq-web internal/handlers/onboarding.go (funnel guard, funnel
// recording, session marks) and internal/session/onboarding.go.
import { redirect, type RequestEvent } from '@sveltejs/kit';
import { setPostHogCaptureOnce } from '#lib/analytics/runtime.server.js';
import { apiJSON } from '#lib/server/api.js';
import { portfolioListIdOrEmpty } from '#lib/features/portfolio/import/brokers.js';
import {
	OnboardingKey,
	requiresPaywall,
	requiresQuestionnaire,
	resumeStep
} from '#lib/server/onboarding.js';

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

export async function recordFunnelComplete(event: RequestEvent): Promise<void> {
	try {
		await patchOnboardingProgress(event, { funnelCompleted: true });
	} catch (err) {
		console.warn('onboarding: record funnel completion', err);
	}
}

// --- session marks (internal/session/onboarding.go) -------------------------

const flags = (event: RequestEvent) => event.locals.session.data.flags;

export async function markOnboardingComplete(event: RequestEvent) {
	await event.locals.session.set(OnboardingKey.Complete, true);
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
	await recordFunnelComplete(event);
	await markOnboardingComplete(event);
	await setPostHogCaptureOnce(event.locals, 'onboarding_completed', { via: 'skip_questions' });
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

export const isOnboardingPaywallPath = (path: string) =>
	path === '/onboarding/paywall' || path === '/onboarding/paywall/continue';

/** funnelStepAfterWelcome: is a stored step past welcome? */
export const funnelStepAfterWelcome = (step: string) =>
	step === 'import' || step === 'budget' || step === 'done';

/**
 * afterOnboardingPath: the next path sign-in set aside for onboarding
 * (popped once), or the dashboard.
 */
export async function afterOnboardingPath(event: RequestEvent): Promise<string> {
	const next = event.locals.session.getString(OnboardingKey.PendingNext) ?? '';
	if (next) await event.locals.session.remove(OnboardingKey.PendingNext);
	if (next.startsWith('/') && !next.startsWith('//')) return next;
	return '/dashboard';
}

/**
 * guardInProgress bounces requests that do not belong on this funnel page and
 * returns the stored funnel step it read ('' when none), so a page can decide
 * what to record without a second backend call.
 */
export async function guardInProgress(event: RequestEvent): Promise<string> {
	const path = event.url.pathname;
	if (requiresQuestionnaire(event) && path !== '/onboarding/questionnaire')
		redirect(303, '/onboarding/questionnaire');
	if (requiresPaywall(event) && !isOnboardingPaywallPath(path))
		redirect(303, '/onboarding/paywall');
	if (isOnboardingPaywallPath(path)) return '';
	if (path === '/onboarding/done') return '';
	const { step, needs } = await resumeStep(event);
	if (!needs) redirect(303, await afterOnboardingPath(event));
	// resumeStep may have re-armed the questionnaire or paywall for a new
	// session; send the user there rather than past it.
	if (requiresQuestionnaire(event)) redirect(303, '/onboarding/questionnaire');
	if (requiresPaywall(event)) redirect(303, '/onboarding/paywall');
	return step;
}

/** redirectAfterImport target: the budget step; once onboarded, a CSV import returns to the portfolio, a manual one to Settings → Integrations. */
export function afterImportPath(
	event: RequestEvent,
	source: 'csv' | 'manual',
	portfolioListId?: string
): string {
	if (!isOnboardingComplete(event)) return '/onboarding/budget';
	if (source === 'manual') return '/settings/integrations?import=manual';
	const id = portfolioListIdOrEmpty(portfolioListId);
	return id ? '/portfolio?portfolio=' + encodeURIComponent(id) : '/portfolio';
}
