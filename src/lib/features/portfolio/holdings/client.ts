// Browser side of the holdings position endpoints: what hx-get / hx-post /
// hx-put / hx-delete did. A 2xx answer is a PositionActionResult; anything
// else is dropped, as the Go app's htmx config dropped 4xx/5xx (noSwap).

import type { HoldingsPoll } from './holdings.server.js';
import type { HoldingsViewModel, PositionActionResult } from './types.js';

export async function positionAction(
	url: string,
	method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
	form?: HTMLFormElement
): Promise<PositionActionResult | null> {
	const init: RequestInit = { method, headers: { accept: 'application/json' } };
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
		if (!res.ok) return null;
		return await res.json<PositionActionResult>();
	} catch {
		return null;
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
