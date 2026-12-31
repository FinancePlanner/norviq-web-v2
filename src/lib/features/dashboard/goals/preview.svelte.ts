// The plan with changes that are not saved: asks the server, a moment after the
// last change.
import { GOAL_TEXT } from './goal-form.js';
import type { MoneyPlan, MoneyPlanPreviewInput } from './plan-types.js';

export class SessionExpired extends Error {}
/** The plan is in another currency than the changes. */
export class PlanChanged extends Error {}
export class UnsupportedCurrency extends Error {}

export type SendPreview = (input: MoneyPlanPreviewInput, signal: AbortSignal) => Promise<MoneyPlan>;

export interface Preview {
	/** The last answer. It stays while a newer one is on its way, and when that one fails. */
	readonly plan: MoneyPlan | null;
	readonly busy: boolean;
	readonly problem: '' | 'session' | 'changed' | 'currency' | 'failed';
	/** Asks for the plan with all changes so far. */
	ask(input: MoneyPlanPreviewInput): void;
	/** Back to no changes, without a request. */
	stop(): void;
}

export const sendPreview: SendPreview = async (input, signal) => {
	const res = await fetch('/goals/preview', {
		method: 'POST',
		headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
		body: JSON.stringify(input),
		signal
	});
	// Signed out, the request ends at the login page: a redirect, or a page instead of JSON.
	const json = res.headers.get('content-type')?.includes('application/json') ?? false;
	if (res.status === 401 || res.redirected || (res.ok && !json)) throw new SessionExpired();
	if (res.status === 409) throw new PlanChanged();
	if (!res.ok) {
		const refusal = await res.json<{ problem?: string }>().catch(() => null);
		if (refusal?.problem === GOAL_TEXT.unsupported) throw new UnsupportedCurrency();
		throw new Error(`preview: ${res.status}`);
	}
	return res.json<MoneyPlan>();
};

export function createPreview(send: SendPreview, wait = 250): Preview {
	let plan = $state.raw<MoneyPlan | null>(null);
	let busy = $state(false);
	let problem = $state<Preview['problem']>('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	let request: AbortController | undefined;

	function cancel() {
		clearTimeout(timer);
		request?.abort();
		request = undefined;
	}

	async function load(input: MoneyPlanPreviewInput) {
		const current = new AbortController();
		request = current;
		try {
			const answer = await send(input, current.signal);
			if (request !== current) return;
			plan = answer;
		} catch (err) {
			if (request !== current) return;
			if (err instanceof SessionExpired) problem = 'session';
			else if (err instanceof PlanChanged) problem = 'changed';
			else problem = err instanceof UnsupportedCurrency ? 'currency' : 'failed';
		}
		busy = false;
	}

	return {
		get plan() {
			return plan;
		},
		get busy() {
			return busy;
		},
		get problem() {
			return problem;
		},
		ask(input) {
			cancel();
			busy = true;
			problem = '';
			timer = setTimeout(() => void load(input), wait);
		},
		stop() {
			cancel();
			plan = null;
			busy = false;
			problem = '';
		}
	};
}
