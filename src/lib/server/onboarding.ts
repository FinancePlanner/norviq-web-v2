import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from './api.js';
import { setPostHogCaptureOnce } from '../analytics/runtime.server.js';

// Port of norviq-web internal/onboarding/gate.go + internal/session/onboarding.go.
// Flag names match the Go session keys.

export const OnboardingKey = {
	Complete: 'onboardingComplete',
	QuestionnaireRequired: 'onboardingQuestionnaireRequired',
	QuestionnaireComplete: 'onboardingQuestionnaireComplete',
	QuestionnaireGoal: 'onboardingQuestionnaireGoal',
	QuestionnaireSkipped: 'onboardingQuestionnaireSkipped',
	Currency: 'onboardingCurrency',
	PaywallRequired: 'onboardingPaywallRequired',
	PaywallComplete: 'onboardingPaywallComplete',
	FunnelResumedSent: 'guidedFunnelResumedSent',
	PendingNext: 'onboardingPendingNext',
	/** It is over, and the server could not be told. */
	EndUnrecorded: 'onboardingEndUnrecorded',
	PostHogCaptureEvent: 'posthogCaptureEvent'
} as const;

export interface OnboardingProgress {
	funnelStep?: string | null;
	funnelCompletedAt?: string | null;
	[k: string]: unknown;
}

/** What GET /v1/onboarding/answers says. `updatedAt` is only there when something is stored. */
interface StoredAnswers {
	goal?: string;
	updatedAt?: string;
}

/** The steps past the questions and Free or Pro. */
const LATER_STEPS = new Set(['import', 'budget', 'done']);
export const QUESTIONS_PATH = '/onboarding/questionnaire';
export const PLANS_PATH = '/onboarding/paywall';

/**
 * Where someone stands. The session comes before the server: a write to the server that failed
 * leaves it behind. `/onboarding` knows the way for the rest.
 */
export function funnelPath(event: RequestEvent, step: string | null): string {
	if (requiresQuestionnaire(event)) return QUESTIONS_PATH;
	if (requiresPaywall(event)) return PLANS_PATH;
	if (step && LATER_STEPS.has(step)) return '/onboarding/' + step;
	return '/onboarding';
}

/** Same-origin relative path from ?next= / form next, or ''. */
export function safeNextPath(next: string | null | undefined): string {
	const v = (next ?? '').trim();
	// A browser drops a tab or a line break, and "/<tab>/host" is then another site.
	if (!v.startsWith('/') || v.startsWith('//') || /[\\\p{Cc}]/u.test(v)) return '';
	return v;
}

/** Onboarding finds its own way, so none of its pages is one to come back to after it. */
export function isOnboardingPage(path: string): boolean {
	let { pathname } = new URL(path, 'http://norviq');
	try {
		// As the router reads it.
		pathname = decodeURI(pathname);
	} catch {
		// Not an address anyone can be sent back to.
		return true;
	}
	return pathname === '/onboarding' || pathname.startsWith('/onboarding/');
}

/** The stored answers, 'none', or null when they could not be read. */
export async function readAnswers(event: RequestEvent): Promise<StoredAnswers | 'none' | null> {
	try {
		const answers = await apiJSON<StoredAnswers>(
			event,
			'GET',
			'/v1/onboarding/answers',
			undefined,
			{ signal: AbortSignal.timeout(3000) }
		);
		return answers.updatedAt ? answers : 'none';
	} catch (err) {
		console.warn('onboarding: could not read the answers', err);
		return null;
	}
}

/**
 * The stored step: '' without one, null when it could not be read. Opens the questions or Free or
 * Pro in the session when they are still to come.
 */
export async function resumeStep(
	event: RequestEvent
): Promise<{ step: string | null; needs: boolean }> {
	const s = event.locals.session;
	if (s.get(OnboardingKey.Complete)) return { step: '', needs: false };
	let progress: OnboardingProgress;
	try {
		progress = await apiJSON<OnboardingProgress>(event, 'GET', '/v1/onboarding', undefined, {
			signal: AbortSignal.timeout(3000)
		});
	} catch (err) {
		if (isAPIError(err) && err.notFound) {
			console.warn('onboarding gate: onboarding endpoint missing, letting user through');
			return { step: '', needs: false };
		}
		console.warn('onboarding gate: could not read onboarding progress', err);
		return { step: null, needs: true };
	}
	if (progress.funnelCompletedAt) {
		await s.set(OnboardingKey.Complete, true);
		return { step: '', needs: false };
	}
	const step = progress.funnelStep ?? '';
	if (!s.get(OnboardingKey.FunnelResumedSent)) {
		if (step && !s.get(OnboardingKey.PostHogCaptureEvent)) {
			await setPostHogCaptureOnce(event.locals, 'onboarding_funnel_resumed', { step });
		}
		await s.set(OnboardingKey.FunnelResumedSent, true);
	}
	if (LATER_STEPS.has(step)) {
		// Passed on another device. What is still open here is from before.
		if (requiresQuestionnaire(event) || requiresPaywall(event))
			await s.remove(OnboardingKey.QuestionnaireRequired, OnboardingKey.PaywallRequired);
	} else if (await questionsOpen(event, step)) {
		await s.set(OnboardingKey.QuestionnaireRequired, true);
	} else if (!s.get(OnboardingKey.PaywallComplete)) {
		s.data.flags[OnboardingKey.PaywallComplete] = false;
		await s.set(OnboardingKey.PaywallRequired, true);
	}
	return { step, needs: true };
}

async function questionsOpen(event: RequestEvent, step: string): Promise<boolean> {
	const s = event.locals.session;
	if (s.get(OnboardingKey.QuestionnaireComplete)) return false;
	if (step === '' || step === 'questionnaire') return true;
	if (step !== 'welcome') return false;
	if (s.get(OnboardingKey.QuestionnaireRequired)) return true;
	// The web stored this step for everyone who signed up with Google or Apple, and for those who
	// had answered and were past Free or Pro. Only the answers tell them apart.
	const answers = await readAnswers(event);
	// Not readable: asking again loses nothing, the server keeps the first answers.
	if (!answers || answers === 'none') return true;
	s.data.flags[OnboardingKey.QuestionnaireComplete] = true;
	s.data.flags[OnboardingKey.PaywallComplete] = true;
	await s.set(OnboardingKey.QuestionnaireGoal, answers.goal ?? '');
	return false;
}

/** Where someone who is not finished belongs, null for the rest. */
export async function resume(event: RequestEvent): Promise<string | null> {
	const { step, needs } = await resumeStep(event);
	return needs ? funnelPath(event, step) : null;
}

export function requiresQuestionnaire(event: RequestEvent): boolean {
	const s = event.locals.session;
	return (
		!s.get(OnboardingKey.Complete) &&
		!!s.get(OnboardingKey.QuestionnaireRequired) &&
		!s.get(OnboardingKey.QuestionnaireComplete)
	);
}

export function requiresPaywall(event: RequestEvent): boolean {
	const s = event.locals.session;
	return (
		!s.get(OnboardingKey.Complete) &&
		!!s.get(OnboardingKey.PaywallRequired) &&
		!s.get(OnboardingKey.PaywallComplete)
	);
}

/** Where to send a reader who just signed in (gate.go PostAuthRedirect). */
export async function postAuthRedirect(
	event: RequestEvent,
	nextRaw?: string | null
): Promise<string> {
	const next = safeNextPath(nextRaw ?? event.url.searchParams.get('next'));
	// Outside the gate on purpose: someone letting another app in must not be interrupted.
	if (next.split(/[?#]/)[0] === '/oauth/consent') return next;
	const path = await resume(event);
	if (!path) return next || '/dashboard';
	if (next && !isOnboardingPage(next))
		await event.locals.session.set(OnboardingKey.PendingNext, next);
	return path;
}
