// Browser side of the holdings position endpoints: what hx-get / hx-post /
// hx-put / hx-delete did. A 2xx answer is a PositionActionResult; anything
// else is a Failure, for which `failureSentence` has the words.

import type { HoldingsPoll } from './holdings.server.js';
import type { HoldingsViewModel, PositionActionResult } from './types.js';

/** Refused: a status said no. Unanswered: nothing readable came back, so it may be done. */
export type Failure = 'refused' | 'unanswered';
export type Change = 'add' | 'edit' | 'sell' | 'alert' | 'delete' | 'remove-alert';

/** For a change that may be done: the person checks before sending it again. */
const UNANSWERED: Record<Change, string> = {
	add: 'No answer from Norviq. This may have been saved: check your holdings before you try again.',
	edit: 'No answer from Norviq. This may have been saved: check your holdings before you try again.',
	sell: 'No answer from Norviq. This may have been saved: check your holdings before you try again.',
	alert: 'No answer from Norviq. This may have been saved: check your alerts before you try again.',
	delete:
		'No answer from Norviq. This may have gone through: check your holdings before you try again.',
	'remove-alert':
		'No answer from Norviq. This may have gone through: check your alerts before you try again.'
};
const REFUSED: Record<Change, string> = {
	add: 'Failed to create position. Check your connection and try again.',
	edit: 'Failed to update position. Check your connection and try again.',
	sell: 'Failed to sell shares. Check your connection and try again.',
	alert: 'Failed to save price alert. Check your connection and try again.',
	delete: "Couldn't delete the position. Try again.",
	'remove-alert': 'Failed to remove alert'
};

/** What to say when a change failed; '' for one with an answer to apply. */
export function failureSentence(change: Change, result: PositionActionResult | Failure): string {
	if (typeof result !== 'string') return '';
	return (result === 'refused' ? REFUSED : UNANSWERED)[change];
}

/** Whether a form says that its change may be done, also where the server found that out. */
export const unsure = (sentence: string) => Object.values(UNANSWERED).includes(sentence);

export const positionAction = (
	url: string,
	method: Method = 'GET',
	form?: HTMLFormElement
): Promise<PositionActionResult | Failure> =>
	request<PositionActionResult>(url, method, form, FORM_LIMIT);

/** How long a form of a dialog waits for an answer, in ms. */
export const FORM_LIMIT = 30_000;

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Asks for a form, or sends one. Given a `limit` in ms, it waits no longer for the answer. */
export async function request<T>(
	url: string,
	method: Method = 'GET',
	form?: HTMLFormElement,
	limit?: number
): Promise<T | Failure> {
	const init: RequestInit = { method, headers: { accept: 'application/json' } };
	if (limit) init.signal = AbortSignal.timeout(limit);
	if (form) {
		// htmx sent non-multipart forms url-encoded.
		const body = new URLSearchParams();
		for (const [k, v] of new FormData(form)) if (typeof v === 'string') body.append(k, v);
		init.body = body;
		(init.headers as Record<string, string>)['content-type'] = 'application/x-www-form-urlencoded';
	}
	// The .htmx-request spinner CSS keys off the form while the request runs.
	form?.classList.add('htmx-request');
	try {
		const res = await fetch(url, init);
		// 504: the server asked, and got no answer itself.
		if (!res.ok) return res.status === 504 ? 'unanswered' : 'refused';
		return await res.json<T>();
	} catch {
		return 'unanswered';
	} finally {
		form?.classList.remove('htmx-request');
	}
}

/**
 * Runs `run` one at a time: a call while the last one is still waiting does nothing,
 * so Enter pressed twice in a form sends it once.
 */
export function oneAtATime<A extends unknown[]>(run: (...args: A) => Promise<void> | void) {
	let running = false;
	return async (...args: A): Promise<void> => {
		if (running) return;
		running = true;
		try {
			await run(...args);
		} finally {
			running = false;
		}
	};
}

/** positionActionURL: ?portfolio= when the address names one, ?range= unless 1M. */
export function positionActionURL(path: string, rangeKey: string, portfolio = ''): string {
	const query = new URLSearchParams();
	if (portfolio !== '') query.set('portfolio', portfolio);
	if (rangeKey !== '' && rangeKey !== '1M') query.set('range', rangeKey);
	// Not `query.size`: older browsers have none, and would drop the query.
	const search = query.toString();
	return search ? `${path}?${search}` : path;
}

export type HoldingsPollAnswer = HoldingsPoll & { updatedAt: string };

/** Whether an answer belongs to this page load, rather than to the one before it. */
const current = (vm: HoldingsViewModel, poll: HoldingsPollAnswer) => poll.at >= vm.loadedAt;

/**
 * Whether the answer lists other holdings than the page does (added or sold
 * elsewhere): its figures would not add up over these rows, so the page reloads.
 */
export function holdingsChanged(vm: HoldingsViewModel, poll: HoldingsPollAnswer | null): boolean {
	if (!poll || !current(vm, poll)) return false;
	const ids = new Set(poll.rows.map((r) => r.id));
	return ids.size !== vm.positions.length || vm.positions.some((p) => !ids.has(p.id));
}

/** The page with a poll's figures and rows laid over it, both or neither. */
export function withPoll(
	vm: HoldingsViewModel,
	poll: HoldingsPollAnswer | null
): HoldingsViewModel {
	if (!poll || !current(vm, poll) || holdingsChanged(vm, poll)) return vm;
	const rows = new Map(poll.rows.map((r) => [r.id, r]));
	return {
		...vm,
		...poll.figures,
		positions: vm.positions.map((p) => ({ ...p, ...rows.get(p.id) }))
	};
}
