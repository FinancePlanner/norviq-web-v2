// How the stock page's parts ask the API. What fails is told by its part: the
// rest of the page stays.

import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import type { Trouble } from './detail.js';
import { isUpgrade } from './upgrade.js';

export interface Answer<T> {
	/** The body of a 2xx, null without one. */
	body: T | null;
	trouble: Trouble;
}

function troubleOf(err: unknown): Trouble {
	if (!isAPIError(err)) return 'failed';
	if (isUpgrade(err.code)) return 'refused';
	// Nothing on file for the stock, or the API's own source does not cover it.
	if (err.status === 404 || err.code === 'payment_required') return '';
	return err.status === 402 || err.status === 403 ? 'refused' : 'failed';
}

export async function ask<T>(
	event: RequestEvent,
	path: string,
	query?: Record<string, string | number>,
	what = path,
	signal?: AbortSignal
): Promise<Answer<T>> {
	try {
		const body = await apiJSON<T>(event, 'GET', path, undefined, { query, signal });
		return { body: body ?? null, trouble: '' };
	} catch (err) {
		if (!isAPIError(err)) console.warn(`stock ${what} fetch failed`, err);
		return { body: null, trouble: troubleOf(err) };
	}
}

/** What to say of a part that got nothing from any of its requests. */
export function troubleIn(...answers: { trouble: Trouble }[]): Trouble {
	const all = answers.map((answer) => answer.trouble);
	return all.find((t) => t === 'refused') ?? all.find((t) => t === 'failed') ?? '';
}

/**
 * Loads one part of a tab. It never rejects: an answer that cannot be read is a
 * failure of this part alone.
 */
export async function part<T extends { trouble: Trouble }>(
	what: string,
	empty: T,
	load: () => Promise<T>
): Promise<T> {
	try {
		return await load();
	} catch (err) {
		console.warn(`stock ${what} could not be read`, err);
		return { ...empty, trouble: 'failed' };
	}
}
