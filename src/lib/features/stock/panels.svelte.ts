// The earnings transcript of the stock page: the opener shows the dialog at once
// and fills it when the answer is here.

import { openDialog } from '#lib/components/norviq/tui/dialog/index.js';
import type { TranscriptViewModel } from './detail.js';

export const panels = $state<{ transcript: TranscriptViewModel | null }>({ transcript: null });

async function getJSON<T>(url: string): Promise<T | null> {
	try {
		const res = await fetch(url, { headers: { accept: 'application/json' } });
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
