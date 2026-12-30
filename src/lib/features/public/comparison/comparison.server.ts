// The public page of a comparison: /compare/nvda-vs-amd. The backend knows only
// the comparisons that a signed-in user has made; it looks nothing up for a
// visitor. No account and no PUBLIC_API_TOKEN: its limit is per visitor.
import { error, type RequestEvent } from '@sveltejs/kit';
import { comparisonHref } from '#lib/features/insights/markets/comparison.js';
import {
	parseComparisonSlug,
	publicComparisonPath
} from '#lib/features/insights/markets/comparison-path.js';
import {
	MISSING_CACHE_CONTROL,
	PAGE_CACHE_CONTROL,
	urlLang
} from '#lib/features/public/brief/brief.server.js';
import { cached, upstreamError, whitelisted } from '#lib/features/public/brief/exports.server.js';
import { publicAbsoluteURL } from '#lib/features/public/stock/load.server.js';
import { translator, type Locale } from '#lib/i18n/index.js';
import { apiFetch } from '#lib/server/api.js';
import { config } from '#lib/server/env.js';

const UPSTREAM_TIMEOUT = 10_000;

/** The backend's answer. It reads one stored row, or an image it keeps. */
async function upstream(
	event: RequestEvent,
	symbols: string[],
	lang: Locale,
	rest: '' | '/image',
	query: Record<string, string> = {}
): Promise<Response> {
	let res: Response;
	try {
		res = await apiFetch(
			event,
			'GET',
			`/v1/public/comparisons/${encodeURIComponent(symbols.join(','))}${rest}`,
			null,
			{
				auth: 'none',
				query: { lang, ...query },
				headers: { Accept: '*/*' },
				signal: AbortSignal.timeout(UPSTREAM_TIMEOUT)
			}
		);
	} catch (err) {
		console.warn('public comparison', rest, err);
		return upstreamError('network');
	}
	if (res.status !== 200) {
		if (res.status !== 404) console.warn('public comparison', rest, res.status);
		await res.body?.cancel().catch(() => {});
		return upstreamError(res.status);
	}
	return whitelisted(res);
}

/** GET /compare/{slug}/image.png and /og.png. */
export function serveComparisonImage(
	event: RequestEvent,
	format: 'post' | 'preview'
): Promise<Response> | Response {
	const symbols = parseComparisonSlug(event.params.slug ?? '');
	if (!symbols) return upstreamError(404);
	const lang = urlLang(event.url);
	const key = `${event.url.origin}${publicComparisonPath(symbols)}/image?${new URLSearchParams({ lang, format })}`;
	return cached(event, key, () => upstream(event, symbols, lang, '/image', { format }));
}

/** GET /v1/public/comparisons/{symbols}: the image in words. */
interface Answer {
	date: string;
	note: string;
	companies: { symbol: string; name: string; period: string }[];
	rows: { label: string; values: string[] }[];
}

export async function loadComparisonPage(event: RequestEvent) {
	// The page's language is its address's, so that everyone sees the same.
	const lang = urlLang(event.url);
	event.locals.locale = lang;
	// The root layout writes a signed-in reader's name into the page.
	const shared = (value: string) =>
		event.locals.session.isAuthenticated ? 'private, no-store' : value;
	const symbols = parseComparisonSlug(event.params.slug ?? '');
	const res = symbols ? await upstream(event, symbols, lang, '') : null;
	if (!symbols || !res || res.status === 404) {
		event.setHeaders({ 'Cache-Control': shared(MISSING_CACHE_CONTROL) });
		error(404, 'comparison not found');
	}
	if (!res.ok) {
		event.setHeaders({ 'Retry-After': '60' });
		error(503, 'Temporarily unavailable');
	}
	const answer: Answer = await res.json();

	const t = translator(lang);
	const base = config().publicBaseURL;
	const title = symbols.join(' vs ');
	const names = answer.companies.map((c) => c.name);
	const path = publicComparisonPath(symbols, lang);
	const withLang = (file: string) => {
		const [page, query] = path.split('?');
		return `${page}/${file}${query ? `?${query}` : ''}`;
	};
	event.setHeaders({ 'Cache-Control': shared(PAGE_CACHE_CONTROL) });
	return {
		locale: lang,
		title,
		names: names.join(' · '),
		date: answer.date,
		note: answer.note,
		companies: answer.companies,
		rows: answer.rows,
		documentTitle: `${title} · Norviq`,
		description: t(
			'%@ side by side: market value, revenue, profit and valuation. %@.',
			names.join(', '),
			answer.date
		),
		canonicalURL: publicAbsoluteURL(base, path),
		ogImageURL: publicAbsoluteURL(base, withLang('og.png')),
		imageURL: withLang('image.png'),
		// Signed out, this asks to sign in first and then opens the comparison.
		makeOwnURL: comparisonHref(symbols),
		otherLanguage:
			lang === 'pt-PT'
				? { code: 'en', label: 'English', href: publicComparisonPath(symbols) }
				: { code: 'pt-PT', label: 'Português', href: publicComparisonPath(symbols, 'pt-PT') }
	};
}

export type ComparisonPageVM = Awaited<ReturnType<typeof loadComparisonPage>>;
