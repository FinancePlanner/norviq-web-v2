// GET /v1/cadence/zones?scope=holdings|watchlist, read with the visitor's
// session: the list and its guards are per user. Never throws: the page shows
// an "off" or error state instead of an error page.

import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import type { CadenceListItemDTO } from '#lib/features/stock/cadence/types.js';
import { cadenceZonesModel, type CadenceScope, type CadenceZonesModel } from './model.js';

export interface CadenceZonesVM {
	/** `off`: the API answered 404 (Cadence is not on for this account). */
	state: 'ok' | 'off' | 'error';
	model: CadenceZonesModel | null;
}

function isItem(v: unknown): v is CadenceListItemDTO {
	if (!v || typeof v !== 'object') return false;
	const o = v as Record<string, unknown>;
	return typeof o.symbol === 'string' && typeof o.status === 'string';
}

export async function loadCadenceZones(
	event: RequestEvent,
	scope: CadenceScope
): Promise<CadenceZonesVM> {
	try {
		const body = await apiJSON(event, 'GET', `/v1/cadence/zones?scope=${scope}`);
		if (!Array.isArray(body) || !body.every(isItem)) {
			throw new Error('cadence zones: unexpected body');
		}
		const items = body.map((i) => ({
			...i,
			confirmed: i.confirmed ?? null,
			forming: i.forming ?? null
		}));
		return { state: 'ok', model: cadenceZonesModel(items) };
	} catch (err) {
		if (isAPIError(err) && err.status === 404) return { state: 'off', model: null };
		console.warn('cadence zones fetch failed', scope, isAPIError(err) ? err.status : err);
		return { state: 'error', model: null };
	}
}
