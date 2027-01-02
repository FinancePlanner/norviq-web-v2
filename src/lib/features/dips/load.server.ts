// GET /v1/dips?scope=holdings|watchlist, read with the visitor's session.
// Never throws: the page shows an error state instead of an error page.

import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import type { DipItemDTO, DipListDTO, DipScope } from './types.js';

export interface DipsVM {
	state: 'ok' | 'error';
	/** Null on an error. */
	list: DipListDTO | null;
}

type RawItem = Pick<DipItemDTO, 'symbol' | 'status'> & Partial<DipItemDTO>;

function isItem(v: unknown): v is RawItem {
	if (!v || typeof v !== 'object') return false;
	const o = v as Record<string, unknown>;
	return typeof o.symbol === 'string' && typeof o.status === 'string';
}

export async function loadDips(event: RequestEvent, scope: DipScope): Promise<DipsVM> {
	try {
		const body = await apiJSON<{ asOf?: string | null; items?: unknown } | undefined>(
			event,
			'GET',
			`/v1/dips?scope=${scope}`
		);
		const items = body?.items;
		if (!Array.isArray(items) || !items.every(isItem)) throw new Error('dips: unexpected body');
		return {
			state: 'ok',
			list: {
				asOf: body?.asOf ?? null,
				items: items.map((i) => ({
					...i,
					sessions: i.sessions ?? 0,
					distances: i.distances ?? {},
					trend: i.trend ?? []
				}))
			}
		};
	} catch (err) {
		console.warn('dips fetch failed', scope, isAPIError(err) ? err.status : err);
		return { state: 'error', list: null };
	}
}
