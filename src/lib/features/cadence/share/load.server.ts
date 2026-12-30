// GET /v1/cadence/share, read with the visitor's session. Never throws: the
// page shows an "off" or error state instead of an error page.

import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import type { ShareSet } from './model.js';

export interface ShareSetVM {
	/** `off`: the API answered 404 (Cadence is not on for this account). */
	state: 'ok' | 'off' | 'error';
	set: ShareSet;
}

const none: ShareSet = { items: [], skipped: [] };

function isShareSet(v: unknown): v is ShareSet {
	if (!v || typeof v !== 'object') return false;
	const o = v as Partial<Record<keyof ShareSet, unknown>>;
	return (
		Array.isArray(o.items) &&
		Array.isArray(o.skipped) &&
		o.items.every(
			(i: unknown) => !!i && typeof i === 'object' && 'lines' in i && Array.isArray(i.lines)
		)
	);
}

export async function loadShareSet(
	event: RequestEvent,
	symbols: string[],
	lang: string
): Promise<ShareSetVM> {
	if (symbols.length === 0) return { state: 'ok', set: none };
	try {
		const body = await apiJSON(event, 'GET', '/v1/cadence/share', undefined, {
			query: { symbols: symbols.join(','), lang }
		});
		if (!isShareSet(body)) throw new Error('cadence share: unexpected body');
		return { state: 'ok', set: body };
	} catch (err) {
		if (isAPIError(err) && err.status === 404) return { state: 'off', set: none };
		console.warn('cadence share fetch failed', isAPIError(err) ? err.status : err);
		return { state: 'error', set: none };
	}
}
