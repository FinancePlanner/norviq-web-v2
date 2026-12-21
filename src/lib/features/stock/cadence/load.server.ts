// The Cadence detail for one symbol (GET /v1/cadence/zones/:symbol), read with
// the visitor's session: the reading is per user (plan, bull-range guard).

import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import type { CadenceStockDetailDTO, CadenceTabVM } from './types.js';

export async function loadCadenceDetail(
	event: RequestEvent,
	symbol: string
): Promise<CadenceStockDetailDTO> {
	const detail = await apiJSON<CadenceStockDetailDTO | undefined>(
		event,
		'GET',
		`/v1/cadence/zones/${encodeURIComponent(symbol)}`
	);
	if (!detail || typeof detail.symbol !== 'string' || typeof detail.status !== 'string') {
		throw new Error('cadence detail: unexpected body');
	}
	return { ...detail, timeframes: detail.timeframes ?? {} };
}

export async function loadCadenceTab(event: RequestEvent, symbol: string): Promise<CadenceTabVM> {
	try {
		return { detail: await loadCadenceDetail(event, symbol), error: '' };
	} catch (err) {
		console.warn('stock cadence fetch failed', symbol, isAPIError(err) ? err.status : err);
		return { detail: null, error: 'Cadence is unavailable right now. Try again in a moment.' };
	}
}
