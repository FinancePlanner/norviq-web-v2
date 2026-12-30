// Passes on a Cadence share image with the caller's session. The backend draws
// it, because drawing would exceed the Worker's CPU limit.

import type { RequestEvent } from '@sveltejs/kit';
import { urlLang } from '#lib/features/public/brief/brief.server.js';
import { whitelisted } from '#lib/features/public/brief/exports.server.js';
import { apiFetch } from '#lib/server/api.js';

const UPSTREAM_TIMEOUT = 25_000;

const plain = (status: number, text: string) =>
	new Response(text, { status, headers: { 'cache-control': 'no-store' } });

export async function cadenceShareImage(
	event: RequestEvent,
	path: string,
	query: Record<string, string> = {}
): Promise<Response> {
	// hooks.server.ts redirects a signed-out request to /login. The client
	// fetches this as an image, so answer 401 here too.
	if (!event.locals.session?.auth) return plain(401, 'Unauthorized');
	const shape = event.url.searchParams.get('shape') === 'portrait' ? 'portrait' : 'wide';
	const known = event.request.headers.get('if-none-match');
	let upstream: Response;
	try {
		upstream = await apiFetch(event, 'GET', path, null, {
			query: { ...query, shape, lang: urlLang(event.url) },
			headers: { Accept: 'image/png', ...(known ? { 'If-None-Match': known } : {}) },
			signal: AbortSignal.timeout(UPSTREAM_TIMEOUT)
		});
	} catch (err) {
		console.warn('cadence share image', err);
		return plain(502, 'The image is unavailable');
	}
	if (upstream.status === 200 || upstream.status === 304) return whitelisted(upstream);
	await upstream.body?.cancel().catch(() => {});
	if (upstream.status === 401 || upstream.status === 404)
		return plain(upstream.status, 'No image to share');
	console.warn('cadence share image', upstream.status);
	return plain(502, 'The image is unavailable');
}
