// The stock page's three hx-get modal fragments (position actions are the
// portfolio feature's): earnings transcript and valuation form. Each opener
// shows the dialog at once (data-tui-dialog-trigger) and swaps the panel when
// the fragment answers.

import { openDialog } from '#lib/components/norviq/tui/dialog/index.js';
import type { TranscriptViewModel, ValuationResult } from './detail.js';

export const panels = $state<{
	transcript: TranscriptViewModel | null;
	valuation: ValuationResult | null;
}>({
	transcript: null,
	valuation: null
});

async function getJSON<T>(url: string, init?: RequestInit): Promise<T | null> {
	try {
		// Headers, not an object spread: init.headers may be a Headers or a list of pairs.
		const headers = new Headers(init?.headers);
		if (!headers.has('accept')) headers.set('accept', 'application/json');
		const res = await fetch(url, { ...init, headers });
		if (!res.ok) return null;
		return (await res.json()) as T;
	} catch {
		return null;
	}
}

export async function openTranscript(symbol: string, dateISO: string) {
	openDialog('transcript-dialog');
	panels.transcript = (await getJSON<TranscriptViewModel>(
		`/portfolio/${symbol.toLowerCase()}/earnings/transcript?date=${dateISO}`
	)) ?? {
		symbol,
		date: dateISO,
		quarter: '',
		content: '',
		error: 'Could not load this transcript.'
	};
}

let openings = 0;

/** The dialog, empty until the form of this stock is here. */
export async function openValuation(symbol: string) {
	panels.valuation = null;
	openDialog('valuation-action-dialog');
	const opening = ++openings;
	const result = await getJSON<ValuationResult>(`/portfolio/${symbol}/valuation/edit`);
	// The dialog may be that of another stock by now.
	if (opening !== openings) return;
	panels.valuation = result ?? { panel: 'error', message: "Couldn't load the form. Try again." };
}

/**
 * Saves the form. It answers why that failed, in a sentence, else ''. Sent again, a
 * form that was saved after all saves the same.
 */
export async function saveValuation(form: HTMLFormElement, symbol: string): Promise<string> {
	const body = new URLSearchParams();
	for (const [k, v] of new FormData(form)) if (typeof v === 'string') body.append(k, v);
	form.classList.add('htmx-request');
	const result = await getJSON<ValuationResult>(`/portfolio/${symbol}/valuation/edit`, {
		method: 'POST',
		body,
		headers: { 'content-type': 'application/x-www-form-urlencoded' }
	});
	form.classList.remove('htmx-request');
	if (!result) return 'Could not save valuation. Check your ranges and try again.';
	return 'panel' in result && result.panel === 'error' ? result.message : '';
}
