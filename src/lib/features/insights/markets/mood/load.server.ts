// GET /v1/market/mood. Never throws: the panel is an extra on its pages, so it
// is left out when the feature is off (404), has no reading yet, or fails.

import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import { marketMoodModel, type MarketMoodDTO } from './model.js';
import type { MarketMoodModel } from './view.js';

/** A stored reading, so a slow answer is a sick server: stop holding the page's stream open. */
const TIMEOUT_MS = 5_000;

function isMood(v: unknown): v is MarketMoodDTO {
	if (!v || typeof v !== 'object') return false;
	const o = v as Record<string, unknown>;
	const list = (x: unknown) => x === undefined || x === null || Array.isArray(x);
	return typeof o.status === 'string' && list(o.comparisons) && list(o.inputs);
}

export async function loadMarketMood(event: RequestEvent): Promise<MarketMoodModel | null> {
	try {
		const body = await apiJSON(event, 'GET', '/v1/market/mood', undefined, {
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (!isMood(body)) throw new Error('market mood: unexpected body');
		return marketMoodModel(body);
	} catch (err) {
		if (!(isAPIError(err) && err.status === 404))
			console.warn('market mood fetch failed', isAPIError(err) ? err.status : err);
		return null;
	}
}
