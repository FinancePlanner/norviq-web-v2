// Port of norviq-web internal/handlers/market_brief_page.go: the market
// brief's public permalinks /brief/{date}/{slot} (page, og.png, card.png) and
// /brief (redirect to the latest). iOS links to the same URLs, so their shape
// is a contract.
//
// The language is the URL's ?lang=pt-PT, never the cookie or
// Accept-Language: a shared link renders in the sharer's language, and each
// language has one canonical URL (English without a query).
//
// The mapping and query rules are the dashboard card's
// (#lib/features/dashboard/market-brief/load.server.js). This module keeps its
// own per-isolate cache because a page must tell a failed fetch (503) from
// "no brief" (404), which the card's cache does not record. Go's rendered-page
// cache is not ported: the brief lookup is cached, and Cache-Control lets a
// shared cache hold the HTML for five minutes as in Go.
import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { apiFetch } from '#lib/server/api.js';
import { config } from '#lib/server/env.js';
import {
	normalizeLanguage,
	translator,
	LANGUAGE_ENGLISH,
	LANGUAGE_PTPT,
	type Locale
} from '#lib/i18n/index.js';
import { build as buildShareLinks, tag, type Links } from '#lib/sharelinks.js';
import {
	mapMarketBrief,
	parseMarketBriefQuery
} from '#lib/features/dashboard/market-brief/load.server.js';
import {
	marketBriefTitleKey,
	type MarketBriefVM
} from '#lib/features/dashboard/market-brief/types.js';
import { editionPageVM, type EditionPageVM } from './edition/map.js';
import { editionStrings, pageLabels, type PageLabels } from './edition/strings.js';
import type {
	CatalystDTO,
	CurveDTO,
	EditionDTO,
	EditionInstrumentDTO,
	EditionMoverDTO,
	EditionMoversDTO,
	EditionSourceDTO,
	MarketSessionDTO,
	NarrativeDTO,
	NarrativeItemDTO,
	ProvenanceDTO
} from './edition/types.js';
import type { ExportFormat } from './export/types.js';
import type { ExportFile } from './exports.server.js';

type BriefResponse = components['schemas']['MarketBriefResponse'] & {
	edition?: EditionDTO | null;
	narrative?: unknown;
};

const CACHE_TTL = 5 * 60_000;
const FAILURE_TTL = 60_000;
const CACHE_MAX = 256;
const FETCH_TIMEOUT = 10_000;

export const PAGE_CACHE_CONTROL = 'public, max-age=0, s-maxage=300';
export const REDIRECT_CACHE_CONTROL = 'public, max-age=60';
export const MISSING_CACHE_CONTROL = 'public, max-age=60';

const DESCRIPTION_RUNES = 160;
const SHARE_TICKERS = 3;
const SHARE_BULLETS = 3;

export interface Key {
	lang: Locale;
	slot: string;
	date: string;
}

interface Entry {
	vm: MarketBriefVM | null;
	/** The brief's structured market data; null for briefs written before editions. */
	edition: EditionDTO | null;
	/** The brief's analysis; null when the backend sent none. */
	narrative: NarrativeDTO | null;
	failed: boolean;
	/** The refusal was about this visitor only: the next one must not get it. */
	oneVisitor?: boolean;
	expires: number;
}

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<Entry>>();

export class BriefNotFound extends Error {}
export class BriefUnavailable extends Error {}

/** marketBriefPath: a brief's permalink path, without the language. */
export function briefPath(date: string, slot: string): string {
	return '/brief/' + date + '/' + slot;
}

/** The file each format is served as. */
export const FORMAT_FILES: Record<ExportFormat, ExportFile> = {
	og: 'og.png',
	social: 'social.png',
	story: 'story.png',
	pdf: 'report.pdf'
};

/** A root-relative export URL; `query` follows the language with `?` or `&`. */
export function exportPath(
	date: string,
	slot: string,
	file: ExportFile,
	lang: Locale,
	query = ''
): string {
	const base = briefPath(date, slot) + '/' + file + langQuery(lang);
	if (!query) return base;
	return base + (base.includes('?') ? '&' : '?') + query;
}

/** marketBriefLangQuery: none for English, the canonical default. */
export function langQuery(lang: string): string {
	return lang === LANGUAGE_PTPT ? '?lang=' + LANGUAGE_PTPT : '';
}

/** marketBriefURLLang: ?lang=, defaulting to English. */
export function urlLang(url: URL): Locale {
	return normalizeLanguage(url.searchParams.get('lang')) ?? LANGUAGE_ENGLISH;
}

/**
 * parseMarketBriefPermalink: the {date}/{slot} segments under the card's
 * ?slot=&date= rules, and only the canonical spelling of the date.
 */
export function parsePermalink(
	date: string,
	slot: string,
	now = new Date()
): { slot: string; date: string } | null {
	const key = parseMarketBriefQuery(new URLSearchParams({ slot, date }), now);
	if (!key || !key.slot || key.date !== date) return null;
	return key;
}

async function fetchBrief(event: RequestEvent, key: Key): Promise<Entry> {
	if (!config().publicAPIToken)
		return {
			vm: null,
			edition: null,
			narrative: null,
			failed: false,
			expires: Date.now() + CACHE_TTL
		};
	let oneVisitor = false;
	try {
		const res = await apiFetch(event, 'GET', '/v1/market/brief', null, {
			auth: 'public',
			query: {
				lang: key.lang,
				slot: key.slot || undefined,
				date: key.date || undefined,
				include: 'edition'
			},
			signal: AbortSignal.timeout(FETCH_TIMEOUT)
		});
		if (res.status === 200) {
			const body = await res.json<BriefResponse>();
			return {
				vm: mapMarketBrief(body, key.lang),
				edition: validEdition(body.edition),
				narrative: validNarrative(body.narrative),
				failed: false,
				expires: Date.now() + CACHE_TTL
			};
		}
		await res.body?.cancel().catch(() => {});
		if (res.status === 404 && key.slot)
			return {
				vm: null,
				edition: null,
				narrative: null,
				failed: false,
				expires: Date.now() + CACHE_TTL
			};
		// The backend's limit for this endpoint counts each visitor's address.
		oneVisitor = res.status === 429;
		console.warn('load market brief', key, `market brief returned status ${res.status}`);
	} catch (err) {
		console.warn('load market brief', key, err);
	}
	return {
		vm: null,
		edition: null,
		narrative: null,
		failed: true,
		oneVisitor,
		expires: Date.now() + FAILURE_TTL
	};
}

/** An edition the page can trust the shape of; anything else renders as a legacy brief. */
export function validEdition(raw: unknown): EditionDTO | null {
	if (!raw || typeof raw !== 'object') return null;
	const e: Partial<EditionDTO> = raw;
	// Only the shape this page was written for; anything else renders as a
	// legacy brief rather than failing the page.
	if (e.schemaVersion !== 2 || typeof e.id !== 'string' || !e.id) return null;
	if (!Array.isArray(e.instruments) || !Array.isArray(e.series)) return null;
	const finite = isFiniteNumber;
	const instruments = e.instruments
		.filter(
			(i) =>
				typeof i?.symbol === 'string' &&
				finite(i.last) &&
				finite(i.previousClose) &&
				finite(i.change) &&
				finite(i.changePct) &&
				finite(i.precision)
		)
		.map(cleanInstrument);
	const series = e.series.filter(
		(s) =>
			typeof s?.symbol === 'string' &&
			Array.isArray(s.points) &&
			s.points.every((p) => Array.isArray(p) && finite(p[0]) && finite(p[1]))
	);
	const out: EditionDTO = {
		schemaVersion: e.schemaVersion,
		id: e.id,
		kind: e.kind ?? '',
		revision: e.revision ?? 0,
		status: e.status ?? '',
		publishedAt: e.publishedAt ?? '',
		marketDataAsOf: e.marketDataAsOf ?? null,
		timezone: e.timezone ?? '',
		instruments,
		series,
		quality: cleanQuality(e.quality)
	};
	// Each optional part is checked on its own: a bad entry drops that entry,
	// never the edition.
	// The page prints status, name and closeAt: strings, and closeAt a date.
	const sessions = (Array.isArray(e.marketSessions) ? e.marketSessions : [])
		.filter(
			(s): s is MarketSessionDTO => isObject(s) && str(s.market) && str(s.status) && str(s.name)
		)
		.map((s) => {
			const { closeAt, ...rest } = s;
			return typeof closeAt === 'string' && !Number.isNaN(Date.parse(closeAt))
				? { ...rest, closeAt }
				: rest;
		});
	if (sessions.length > 0) out.marketSessions = sessions;
	const provenance = validProvenance(e.provenance);
	if (provenance) out.provenance = provenance;
	const curve = validCurve(e.curve);
	if (curve) out.curve = curve;
	const sources = (Array.isArray(e.sources) ? e.sources : []).filter(validSource);
	if (sources.length > 0) out.sources = sources;
	const catalysts = (Array.isArray(e.catalysts) ? e.catalysts : []).filter(validCatalyst);
	if (catalysts.length > 0) out.catalysts = catalysts;
	const movers = validMovers(e.movers);
	if (movers) out.movers = movers;
	return out;
}

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const str = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isObject = (v: unknown): v is Record<string, unknown> =>
	!!v && typeof v === 'object' && !Array.isArray(v);

const RANGE_FIELDS = ['dayLow', 'dayHigh', 'yearLow', 'yearHigh', 'volume'] as const;

/** Drops a range field that is not a number, and a session that is not a known one. */
function cleanInstrument(i: EditionInstrumentDTO): EditionInstrumentDTO {
	const out: EditionInstrumentDTO = { ...i };
	for (const f of RANGE_FIELDS) {
		if (f in out && out[f] !== null && !isFiniteNumber(out[f])) delete out[f];
	}
	if (
		'session' in out &&
		out.session !== null &&
		out.session !== 'closed' &&
		out.session !== 'early_close'
	)
		delete out.session;
	return out;
}

function cleanQuality(raw: EditionDTO['quality'] | undefined): EditionDTO['quality'] {
	if (!raw) return { degraded: false, model: '', missing: [] };
	const reasons: unknown = raw.missingReasons;
	if (reasons === undefined) return raw;
	const rest = { ...raw };
	delete rest.missingReasons;
	if (!isObject(reasons)) return rest;
	const kept = Object.entries(reasons).filter(([, v]) => typeof v === 'string');
	return kept.length > 0
		? { ...rest, missingReasons: Object.fromEntries(kept) as Record<string, string> }
		: rest;
}

function validCurve(raw: unknown): CurveDTO | null {
	if (!isObject(raw)) return null;
	if (typeof raw.name !== 'string' || !isFiniteNumber(raw.bps) || !isFiniteNumber(raw.changeBps))
		return null;
	return raw as unknown as CurveDTO;
}

function validProvenance(raw: unknown): ProvenanceDTO | null {
	if (!isObject(raw) || !Array.isArray(raw.attempts)) return null;
	const attempts = raw.attempts.filter(
		(a) => isObject(a) && typeof a.model === 'string' && typeof a.outcome === 'string'
	);
	return { ...(raw as unknown as ProvenanceDTO), attempts };
}

/** https only: a source link is rendered as an anchor. */
function isHTTPS(url: unknown): url is string {
	if (typeof url !== 'string') return false;
	try {
		return new URL(url).protocol === 'https:';
	} catch {
		return false;
	}
}

function validSource(raw: unknown): raw is EditionSourceDTO {
	return isObject(raw) && isHTTPS(raw.url) && str(raw.publisher);
}

function validZone(tz: unknown): tz is string {
	if (!str(tz)) return false;
	try {
		return new Intl.DateTimeFormat('en', { timeZone: tz }) instanceof Intl.DateTimeFormat;
	} catch {
		return false;
	}
}

function validCatalyst(raw: unknown): raw is CatalystDTO {
	return isObject(raw) && str(raw.key) && str(raw.date) && validZone(raw.timezone);
}

/**
 * The movers block, or null. The block's own fields are required: a block
 * of another universe, without a parseable asOf or without both lists is
 * dropped whole. A row without its four required fields is dropped alone. A
 * catalystItem that is not a non-negative integer is dropped from its row; 0
 * is an index, the first narrative item.
 */
export function validMovers(raw: unknown): EditionMoversDTO | null {
	if (!isObject(raw)) return null;
	if (raw.universe !== 'us_large_cap') return null;
	if (typeof raw.asOf !== 'string' || Number.isNaN(Date.parse(raw.asOf))) return null;
	if (!Array.isArray(raw.gainers) || !Array.isArray(raw.losers)) return null;
	const gainers = raw.gainers.flatMap(validMover);
	const losers = raw.losers.flatMap(validMover);
	if (gainers.length === 0 && losers.length === 0) return null;
	return { universe: raw.universe, asOf: raw.asOf, gainers, losers };
}

function validMover(raw: unknown): EditionMoverDTO[] {
	if (!isObject(raw)) return [];
	const { symbol, name, price, changePct, catalystItem } = raw;
	if (!str(symbol) || !str(name) || !isFiniteNumber(price) || !isFiniteNumber(changePct)) return [];
	const row: EditionMoverDTO = { symbol, name, price, changePct };
	if (typeof catalystItem === 'number' && Number.isInteger(catalystItem) && catalystItem >= 0)
		row.catalystItem = catalystItem;
	return [row];
}

const NARRATIVE_CATEGORIES = new Set(['equities', 'rates_macro', 'cross_asset', 'policy']);

/**
 * The narrative a page can trust the shape of, or null when there is none.
 * An item without a headline, summary or kind is dropped alone; a narrative
 * with nothing but a regime or a read is still a narrative.
 */
export function validNarrative(raw: unknown): NarrativeDTO | null {
	if (!isObject(raw) || !Array.isArray(raw.items)) return null;
	const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
	const list = (v: unknown) => (Array.isArray(v) ? v.map(text).filter((s) => s !== '') : []);
	const kept: NarrativeItemDTO[] = [];
	for (const [index, it] of raw.items.entries()) {
		if (!isObject(it)) continue;
		const kind = text(it.kind);
		const headline = text(it.headline);
		const summary = text(it.summary);
		if (typeof it.kind !== 'string' || headline === '' || summary === '') continue;
		const category = text(it.category);
		const sourceUrl = text(it.sourceUrl);
		kept.push({
			kind,
			category: NARRATIVE_CATEGORIES.has(category) ? category : '',
			headline,
			summary,
			whyItMatters: text(it.whyItMatters),
			tickers: list(it.tickers),
			sourceUrl: isHTTPS(sourceUrl) ? sourceUrl : '',
			// A mover's catalystItem counts the backend's items, dropped ones too.
			index
		});
	}
	return { regime: text(raw.regime), read: text(raw.read), watch: list(raw.watch), items: kept };
}

function store(k: string, entry: Entry) {
	if (!entries.has(k) && entries.size >= CACHE_MAX) {
		const now = Date.now();
		for (const [key, e] of entries) if (now >= e.expires) entries.delete(key);
		if (entries.size >= CACHE_MAX) return;
	}
	entries.set(k, entry);
}

async function lookup(event: RequestEvent, key: Key): Promise<Entry> {
	const k = `${key.lang}|${key.slot}|${key.date}`;
	const hit = entries.get(k);
	if (hit && Date.now() < hit.expires) return hit;
	let p = inflight.get(k);
	if (!p) {
		p = fetchBrief(event, key).then((fetched) => {
			inflight.delete(k);
			// A failure never replaces a brief we have: keep showing it, and ask
			// again once the failure would have expired.
			const entry = fetched.failed && hit?.vm ? { ...hit, expires: fetched.expires } : fetched;
			if (!entry.oneVisitor) store(k, entry);
			return entry;
		});
		inflight.set(k, p);
	}
	return p;
}

/** find: the brief at key, or throws BriefNotFound / BriefUnavailable. */
export async function findBrief(event: RequestEvent, key: Key): Promise<MarketBriefVM> {
	return (await findEdition(event, key)).brief;
}

/** findEdition: the brief and its edition (null for older briefs). */
export async function findEdition(
	event: RequestEvent,
	key: Key
): Promise<{ brief: MarketBriefVM; edition: EditionDTO | null; narrative: NarrativeDTO | null }> {
	const entry = await lookup(event, key);
	if (entry.failed) throw new BriefUnavailable('market brief backend unavailable');
	const vm = entry.vm;
	if (!vm || !vm.slot || !vm.tradingDateISO) throw new BriefNotFound('market brief not found');
	// Never serve one brief under another's URL.
	if (key.slot && (vm.slot !== key.slot || vm.tradingDateISO !== key.date))
		throw new BriefNotFound('market brief not found');
	return { brief: vm, edition: entry.edition, narrative: entry.narrative };
}

export function briefTitle(lang: Locale, vm: MarketBriefVM): string {
	return translator(lang)(marketBriefTitleKey(vm.slot)) + ' — ' + vm.tradingDate;
}

/** marketBriefItems: the morning notes or the evening stories. */
function items(vm: MarketBriefVM) {
	return [...vm.notes, ...vm.stories];
}

function itemTexts(vm: MarketBriefVM, limit: number): string[] {
	return items(vm)
		.slice(0, limit)
		.map((it) => it.text);
}

/** The first few distinct tickers, for X cashtags. */
function shareTickers(vm: MarketBriefVM): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	for (const it of items(vm)) {
		for (const t of it.tickers) {
			if (out.length === SHARE_TICKERS) return out;
			if (!seen.has(t)) {
				seen.add(t);
				out.push(t);
			}
		}
	}
	return out;
}

/** truncateAtWord: at most n runes, at a word boundary when there is one, ending in "…". */
export function truncateAtWord(s: string, n: number): string {
	const runes = Array.from(s);
	if (runes.length <= n) return s;
	let cut = runes.slice(0, n - 1).join('');
	// Go compares byte offsets: LastIndex(cut, " ") > len(cut)/2.
	const bytes = (x: string) => new TextEncoder().encode(x).length;
	const i = cut.lastIndexOf(' ');
	if (i >= 0 && bytes(cut.slice(0, i)) > Math.floor(bytes(cut) / 2)) cut = cut.slice(0, i);
	return cut.replace(/[ ,.;:—-]+$/u, '') + '…';
}

/** marketBriefDescription: greeting + first item, cut at ~160 runes; the title when empty. */
export function briefDescription(vm: MarketBriefVM, title: string): string {
	const parts: string[] = [];
	if (vm.greeting) parts.push(vm.greeting);
	const first = itemTexts(vm, 1);
	if (first.length > 0) parts.push(first[0]);
	const text = parts.join(' ');
	if (!text) return title;
	return truncateAtWord(text, DESCRIPTION_RUNES);
}

function absolute(base: string, path: string): string {
	return base ? base.replace(/\/+$/, '') + path : path;
}

/** Go's encoding/json escapes <, > and & (and U+2028/2029), so the result is safe inside <script>. */
export function goJSON(value: unknown): string {
	return JSON.stringify(value)
		.replace(/</g, '\\u003c')
		.replace(/>/g, '\\u003e')
		.replace(/&/g, '\\u0026')
		.replace(/\u2028/g, '\\u2028')
		.replace(/\u2029/g, '\\u2029');
}

/** Go json.Marshal of a map sorts the keys. */
function sortedKeys<T extends Record<string, unknown>>(obj: T): T {
	return Object.fromEntries(
		Object.keys(obj)
			.sort()
			.map((k) => [k, obj[k]])
	) as T;
}

export function shareProps(vm: MarketBriefVM, lang: string, surface: string): string {
	return goJSON(sortedKeys({ slot: vm.slot, date: vm.tradingDateISO, lang, surface }));
}

export interface BriefPageVM {
	lang: Locale;
	brief: MarketBriefVM;
	/** The editorial view model; the narrative, when there is one, is rendered into it on the server. */
	edition: EditionPageVM;
	/** The page's own strings, already in its language; never the server-only tables. */
	labels: PageLabels;
	heading: string;
	title: string;
	documentTitle: string;
	description: string;
	canonicalURL: string;
	englishURL: string;
	portugueseURL: string;
	ogImageURL: string;
	modifiedISO: string;
	ogLocale: string;
	ogLocaleAlternate: string;
	publishedISO: string;
	jsonLD: string;
	previousURL: string;
	latestURL: string;
	otherLanguageURL: string;
	otherLanguageCode: string;
	otherLanguageLabel: string;
	share: Links;
	shareProps: string;
	nativeShareURL: string;
	/** The manifest of rendered exports, root-relative. */
	exportsURL: string;
	/** Unversioned export URLs, for when the manifest is unavailable. */
	exportFallback: Record<ExportFormat, string>;
	signedIn: boolean;
}

/** pageVM: every URL built and every string translated, in the URL's language. */
export function pageVM(
	lang: Locale,
	brief: MarketBriefVM,
	signedIn: boolean,
	edition: EditionDTO | null = null,
	narrative: NarrativeDTO | null = null
): BriefPageVM {
	const t = translator(lang);
	const base = config().publicBaseURL;
	const path = briefPath(brief.tradingDateISO, brief.slot);
	const englishURL = absolute(base, path);
	const portugueseURL = absolute(base, path + langQuery(LANGUAGE_PTPT));
	const canonical = lang === LANGUAGE_PTPT ? portugueseURL : englishURL;
	const labels = editionStrings(lang);
	const ed = editionPageVM(brief, edition, lang, labels, narrative);
	const title = ed.editionName + ' — ' + brief.tradingDate;
	const pt = lang === LANGUAGE_PTPT;
	const fallback = (f: ExportFormat) =>
		exportPath(brief.tradingDateISO, brief.slot, FORMAT_FILES[f], lang);
	const vm: BriefPageVM = {
		lang,
		brief,
		edition: ed,
		labels: pageLabels(labels),
		heading: ed.headline,
		title,
		documentTitle: ed.headline + ' — ' + title + ' | Norviq',
		description: briefDescription(brief, title),
		canonicalURL: canonical,
		englishURL,
		portugueseURL,
		ogImageURL: absolute(
			base,
			exportPath(
				brief.tradingDateISO,
				brief.slot,
				'og.png',
				lang,
				edition && edition.revision >= 1 ? 'rev=' + edition.revision : ''
			)
		),
		modifiedISO: edition?.publishedAt ?? brief.generatedAtISO,
		ogLocale: pt ? 'pt_PT' : 'en_US',
		ogLocaleAlternate: pt ? 'en_US' : 'pt_PT',
		publishedISO: brief.generatedAtISO,
		jsonLD: '',
		previousURL:
			brief.previousSlot && brief.previousDate
				? briefPath(brief.previousDate, brief.previousSlot) + langQuery(lang)
				: '',
		latestURL: '',
		otherLanguageURL: pt ? path : path + langQuery(LANGUAGE_PTPT),
		otherLanguageCode: pt ? LANGUAGE_ENGLISH : LANGUAGE_PTPT,
		otherLanguageLabel: pt ? 'English' : 'Português',
		share: buildShareLinks({
			canonical,
			title,
			tickers: shareTickers(brief),
			bullets: itemTexts(brief, SHARE_BULLETS),
			disclaimer: t('AI-written from market data. Not financial advice.'),
			captionCTA: t('Read it on Norviq (link in bio).')
		}),
		shareProps: shareProps(brief, lang, 'page'),
		nativeShareURL: tag(canonical, 'native'),
		exportsURL: path + '/exports.json' + langQuery(lang),
		exportFallback: {
			og: fallback('og'),
			social: fallback('social'),
			story: fallback('story'),
			pdf: fallback('pdf')
		},
		signedIn
	};
	vm.jsonLD = jsonLD(vm, base, lang);
	return vm;
}

function jsonLD(vm: BriefPageVM, base: string, lang: string): string {
	const norviq = { '@type': 'Organization', name: 'Norviq', url: absolute(base, '/') };
	const data: Record<string, unknown> = {
		'@context': 'https://schema.org',
		'@type': 'NewsArticle',
		headline: vm.heading,
		alternativeHeadline: vm.title,
		description: vm.description,
		url: vm.canonicalURL,
		mainEntityOfPage: vm.canonicalURL,
		image: [vm.ogImageURL],
		inLanguage: lang,
		author: norviq,
		publisher: norviq,
		isPartOf: {
			'@type': 'Periodical',
			name: 'Norviq Market Intelligence',
			url: absolute(base, '/brief')
		},
		identifier: vm.edition.editionId
	};
	if (vm.publishedISO) {
		data.datePublished = vm.publishedISO;
		data.dateModified = vm.modifiedISO || vm.publishedISO;
	}
	// Go marshals maps with sorted keys, nested ones too.
	const sortDeep = (v: unknown): unknown =>
		Array.isArray(v)
			? v.map(sortDeep)
			: v && typeof v === 'object'
				? Object.fromEntries(
						Object.keys(v)
							.sort()
							.map((k) => [k, sortDeep((v as Record<string, unknown>)[k])])
					)
				: v;
	return goJSON(sortDeep(data));
}

/** SitemapPaths: the latest brief's permalink in each language. */
export async function briefSitemapPaths(event: RequestEvent): Promise<string[]> {
	if (!config().publicAPIToken) return [];
	const paths: string[] = [];
	for (const lang of [LANGUAGE_ENGLISH, LANGUAGE_PTPT] as Locale[]) {
		try {
			const brief = await findBrief(event, { lang, slot: '', date: '' });
			paths.push(briefPath(brief.tradingDateISO, brief.slot) + langQuery(lang));
		} catch {
			// skipped, as in Go
		}
	}
	return paths;
}
