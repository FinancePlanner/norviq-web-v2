// Builds the editorial view model of a brief: The Open or The Close.
//
// Two inputs. The brief (MarketBriefVM) is always there: its localized
// group titles, formatted rows and the narrative. The edition is there for
// briefs written since editions existed, and carries the raw numbers,
// absolute moves, basis points, as-of times and intraday series. Without it
// the page still renders, from the brief's strings alone, and the blocks
// that need numbers are left out rather than filled in.
import type {
	MarketBriefGroupVM,
	MarketBriefItemVM,
	MarketBriefVM
} from '#lib/features/dashboard/market-brief/types.js';
import {
	CHART_H,
	CHART_W,
	comparativeChart,
	hourTicks,
	sparkline,
	type PctSeries
} from './chart.js';
import {
	bpsUnit,
	directionOf,
	directionWord,
	formatBps,
	formatLevel,
	formatLongDate,
	formatNumber,
	formatPercent,
	formatShortDate,
	formatSigned,
	formatTime,
	formatYield,
	isCalendarDate,
	parseLegacyPercent,
	zonedDate,
	zonedInstant
} from './format.js';
import type {
	CatalystDTO,
	CatalystVM,
	ChartSeriesVM,
	CrossAssetRowVM,
	Direction,
	EditionDTO,
	EditionInstrumentDTO,
	IntradayChartVM,
	NarrativeDTO,
	NarrativeItemDTO,
	ProvenanceVM,
	ScoreGroupVM,
	ScorecardVM,
	SourceVM,
	StoryVM
} from './types.js';
import { moversHTML, moversVM, storyAnchor } from './movers.js';
import type { EditionStrings } from './strings.js';

export const LISBON = 'Europe/Lisbon';

export interface EditionPageVM {
	kind: 'open' | 'close';
	/** "The Close" / "O Fecho". */
	editionName: string;
	editionId: string;
	/** 0 for briefs written before revisions existed. */
	revision: number;
	dateLong: string;
	headline: string;
	dek: string;
	publishedTime: string;
	dataAsOfTime: string;
	degraded: boolean;
	groups: ScoreGroupVM[];
	chart: IntradayChartVM | null;
	lead: StoryVM | null;
	developments: StoryVM[];
	earnings: StoryVM[];
	crossAsset: { title: string; rows: CrossAssetRowVM[] }[];
	/** One line per market closed or closing early today. */
	sessionNotes: string[];
	sources: SourceVM[];
	missing: string[];
	hasEdition: boolean;
	/** The narrative's analysis, shown under the AI-generated label; '' / [] without one. */
	regime: string;
	read: string;
	watch: string[];
	/** True when a shown story carries "Why it matters". */
	hasWhy: boolean;
	catalysts: CatalystVM[];
	/** The one date every catalyst falls on; '' when they span more than one. */
	catalystsDate: string;
	provenance: ProvenanceVM | null;
	/** True when the page carries AI-written analysis: the methodology says what that is. */
	analysisNote: boolean;
	/**
	 * The close edition's large-cap movers as server-built HTML (edition/movers.ts),
	 * every string escaped; '' without the block. Markup, not a component, so the
	 * page's client JS does not grow.
	 */
	moversHTML: string;
}

/** Short tickers for the card meta line ("NDX · US"). */
function shortSymbol(symbol: string): string {
	return symbol.replace(/^\^/, '').replace(/=F$/, '');
}

export function editionKind(slot: string): 'open' | 'close' {
	return slot === 'morning' ? 'open' : 'close';
}

/** MI-2026-11-20-C: the same identifier the backend stamps on editions. */
export function editionId(dateISO: string, slot: string): string {
	return 'MI-' + dateISO + '-' + (slot === 'morning' ? 'O' : 'C');
}

/** Which group leads: the session the edition is named after. */
function leadGroupId(kind: 'open' | 'close'): string[] {
	return kind === 'close' ? ['us_close', 'eu_close'] : ['eu_open', 'us_futures'];
}

function orderGroups(groups: MarketBriefGroupVM[], kind: 'open' | 'close'): MarketBriefGroupVM[] {
	const order = leadGroupId(kind);
	const rank = (id: string) => {
		const i = order.indexOf(id);
		return i < 0 ? order.length : i;
	};
	return [...groups].sort((a, b) => rank(a.id) - rank(b.id));
}

function direction(raw: string): Direction {
	return raw === 'up' || raw === 'down' ? raw : 'flat';
}

/** The signed percent of a legacy row: its unsigned string plus its direction. */
function legacyPct(change: string, d: Direction): number | null {
	const v = parseLegacyPercent(change);
	if (v === null) return null;
	return d === 'down' ? -v : v;
}

interface HeadlineInput {
	groupId: string;
	tone: Direction;
	name: string;
	pct: number;
}

/**
 * A factual headline from the numbers alone: the lead session's tone and
 * its largest mover. Never adjectives the numbers do not carry.
 */
export function headlineFor(h: HeadlineInput, lang: string): string {
	const pt = lang === 'pt-PT';
	const pct = formatPercent(Math.abs(h.pct), lang).replace(/^\+/, '');
	const signed = formatPercent(h.pct, lang);
	const mover = directionOf(h.pct);
	// [subject, verb, higher, lower, mixed] per language.
	const en: Record<string, string[]> = {
		us_close: ['Wall Street', 'closes', 'higher', 'lower', 'ends mixed'],
		eu_close: ['European stocks', 'close', 'higher', 'lower', 'close mixed'],
		eu_open: ['European stocks', 'open', 'higher', 'lower', 'open mixed'],
		us_futures: ['US futures', 'point', 'higher', 'lower', 'are mixed']
	};
	const ptw: Record<string, string[]> = {
		us_close: ['Wall Street', 'fecha', 'em alta', 'em queda', 'fecha mista'],
		eu_close: ['Bolsas europeias', 'fecham', 'em alta', 'em queda', 'fecham mistas'],
		eu_open: ['Bolsas europeias', 'abrem', 'em alta', 'em queda', 'abrem mistas'],
		us_futures: ['Futuros americanos', 'apontam', 'para ganhos', 'para perdas', 'estão mistos']
	};
	const [subject, verb, higher, lower, mixed] =
		(pt ? ptw : en)[h.groupId] ?? (pt ? ptw : en).us_close;
	const tone = h.tone === 'up' ? higher : h.tone === 'down' ? lower : '';
	// Futures name an index they are not: never "the Nasdaq 100 falls". A
	// mover against the session's tone never gets the "as … falls" form.
	if (!tone || mover !== h.tone || h.groupId === 'us_futures') {
		return `${subject} ${tone ? verb + ' ' + tone : mixed}; ${h.name} ${signed}`;
	}
	if (pt)
		return `${subject} ${verb} ${tone}, com o ${h.name} ${mover === 'up' ? 'a ganhar' : 'a cair'} ${pct}`;
	return `${subject} ${verb} ${tone} as the ${h.name} ${mover === 'up' ? 'gains' : 'falls'} ${pct}`;
}

/** "Day 24,810.12–25,120.40" shown; "day range 24,810.12 to 25,120.40" spoken. */
function rangeText(
	label: string,
	low: number | null | undefined,
	high: number | null | undefined,
	lang: string,
	precision: number,
	sep: string
): string {
	if (typeof low !== 'number' || typeof high !== 'number') return '';
	return `${label} ${formatLevel(low, lang, precision)}${sep}${formatLevel(high, lang, precision)}`;
}

function instrumentLabel(
	name: string,
	level: string,
	move: string,
	d: Direction,
	lang: string
): string {
	return `${name}, ${level}, ${directionWord(d, lang)} ${move.replace(/^[+−]/, '')}`;
}

function scorecard(
	row: MarketBriefGroupVM['rows'][number],
	inst: EditionInstrumentDTO | undefined,
	series: EditionDTO['series'][number] | undefined,
	lang: string,
	str: EditionStrings
): ScorecardVM {
	if (!inst) {
		const d = direction(row.direction);
		const pct = legacyPct(row.change, d);
		const changePct = pct === null ? row.change : formatPercent(pct, lang);
		return {
			symbol: row.symbol,
			name: row.name,
			meta: shortSymbol(row.symbol),
			level: row.level,
			change: '',
			changePct,
			direction: d,
			label: instrumentLabel(row.name, row.level, changePct, d, lang),
			spark: null,
			asOf: '',
			session: '',
			dayRange: '',
			yearRange: ''
		};
	}
	const d = directionOf(inst.changePct);
	const level = formatLevel(inst.last, lang, inst.precision);
	const changePct = formatPercent(inst.changePct, lang);
	let spark = null;
	if (series && series.points.length >= 2) {
		spark = sparkline(
			series.points.map((p) => p[1]),
			inst.previousClose
		);
	}
	const session =
		inst.session === 'closed'
			? str.sessionClosed
			: inst.session === 'early_close'
				? str.sessionEarlyClose
				: '';
	const p = inst.precision;
	const dayRange = rangeText(str.dayRange, inst.dayLow, inst.dayHigh, lang, p, '–');
	const yearRange = rangeText(str.yearRange, inst.yearLow, inst.yearHigh, lang, p, '–');
	const spoken = instrumentLabel(row.name || inst.name, level, changePct, d, lang);
	const to = ` ${str.srTo} `;
	const spokenDay = rangeText(str.srDayRange, inst.dayLow, inst.dayHigh, lang, p, to);
	const spokenYear = rangeText(str.srYearRange, inst.yearLow, inst.yearHigh, lang, p, to);
	return {
		symbol: inst.symbol,
		name: row.name || inst.name,
		meta: [shortSymbol(inst.symbol), inst.region].filter(Boolean).join(' · '),
		level,
		change: formatSigned(inst.change, lang, Math.min(inst.precision, 2)),
		changePct,
		direction: d,
		label: [spoken, session, spokenDay, spokenYear].filter(Boolean).join(', '),
		spark,
		asOf: formatTime(inst.asOf, LISBON, lang),
		session,
		dayRange,
		yearRange
	};
}

function tzLabel(tz: string | undefined): string {
	if (tz === 'America/New_York') return 'ET';
	if (tz === 'Europe/Berlin' || tz === 'Europe/Paris') return 'CET';
	if (tz === LISBON) return 'Lisbon';
	return tz ?? 'UTC';
}

const CHART_TONES: ChartSeriesVM['tone'][] = ['line', 'alt', 'info'];

function intradayChart(
	e: EditionDTO,
	kind: 'open' | 'close',
	lang: string,
	str: EditionStrings
): IntradayChartVM | null {
	const bySymbol = new Map(e.instruments.map((i) => [i.symbol, i]));
	const input: (PctSeries & { name: string })[] = [];
	for (const s of e.series) {
		const inst = bySymbol.get(s.symbol);
		if (!inst || !(inst.previousClose > 0) || s.points.length < 2) continue;
		// At 08:15 Lisbon Europe has traded for minutes: charting it beside a
		// night of futures would be a sliver. The Open charts the futures.
		if (kind === 'open' && inst.assetClass !== 'future') continue;
		input.push({
			symbol: s.symbol,
			name: own(str.names, s.symbol) ?? inst.name,
			points: s.points.map(
				([ts, v]) => [ts, (v / inst.previousClose - 1) * 100] as [number, number]
			)
		});
	}
	if (input.length === 0) return null;
	const all = input.flatMap((s) => s.points.map((p) => p[0]));
	const t0 = Math.min(...all);
	const t1 = Math.max(...all);
	const tz = e.series[0]?.timezone || 'America/New_York';
	const ticks = hourTicks(t0, t1, t1 - t0 > 10 * 3600 ? 3 : 1);
	const geo = comparativeChart(input, ticks);
	if (!geo) return null;
	const series: ChartSeriesVM[] = input.map((s, i) => {
		const last = s.points[s.points.length - 1][1];
		return {
			symbol: s.symbol,
			name: s.name,
			tone: CHART_TONES[i % CHART_TONES.length],
			path: geo.paths.get(s.symbol) ?? '',
			last: formatPercent(last, lang),
			direction: directionOf(last)
		};
	});
	// Data-table alternative, sampled every 30 minutes plus the last print.
	const sampleTimes: number[] = [];
	for (let ts = Math.ceil(t0 / 1800) * 1800; ts <= t1; ts += 1800) sampleTimes.push(ts);
	if (sampleTimes[sampleTimes.length - 1] !== t1) sampleTimes.push(t1);
	const valueAt = (s: PctSeries, ts: number) => {
		let best: number | null = null;
		for (const [pt, v] of s.points) if (pt <= ts) best = v;
		return best;
	};
	const tzName = tzLabel(tz);
	const range = `${formatTime(new Date(t0 * 1000).toISOString(), tz, lang)}–${formatTime(new Date(t1 * 1000).toISOString(), tz, lang)} ${tzName}`;
	return {
		title: kind === 'close' ? str.chartTitleClose : str.chartTitleOpen,
		description: series.map((s) => `${s.name} ${s.last}`).join(', ') + ` (${range}).`,
		series,
		yTicks: geo.yTicks.map((y) => ({ y: y.y, label: formatPercent(y.value, lang, 1) })),
		xTicks: geo.xTicks.map((x) => ({
			x: x.x,
			label: formatTime(new Date(x.t * 1000).toISOString(), tz, lang)
		})),
		zero: geo.zero,
		table: {
			columns: [`${str.time} (${tzName})`, ...series.map((s) => s.name)],
			rows: sampleTimes.map((ts) => [
				formatTime(new Date(ts * 1000).toISOString(), tz, lang),
				...input.map((s) => {
					const v = valueAt(s, ts);
					return v === null ? '—' : formatPercent(v, lang);
				})
			])
		},
		timezoneLabel: tzName
	};
}

const DOLLAR_UNITS = new Set(['usd_bbl', 'usd_oz', 'usd_lb', 'usd']);

function crossAssetLevel(inst: EditionInstrumentDTO, lang: string): string {
	if (DOLLAR_UNITS.has(inst.unit)) return '$' + formatNumber(inst.last, lang, inst.precision);
	if (inst.unit === 'fx') return formatNumber(inst.last, lang, inst.precision);
	return formatLevel(inst.last, lang, inst.precision);
}

function crossAsset(
	e: EditionDTO,
	lang: string,
	str: EditionStrings
): { title: string; rows: CrossAssetRowVM[] }[] {
	const sections: { key: string; title: string; rows: CrossAssetRowVM[] }[] = [
		{ key: 'rate', title: str.rates, rows: [] },
		{ key: 'fx', title: str.currencies, rows: [] },
		{ key: 'commodity', title: str.commodities, rows: [] },
		{ key: 'volatility', title: str.volatility, rows: [] },
		{ key: 'crypto', title: str.crypto, rows: [] },
		{ key: 'index', title: str.asia, rows: [] }
	];
	for (const inst of e.instruments) {
		if (inst.group) continue;
		const section = sections.find((s) => s.key === inst.assetClass);
		if (!section) continue;
		const name = own(str.names, inst.symbol) ?? inst.name;
		let level: string;
		let change: string;
		let d: Direction;
		if (inst.assetClass === 'rate' && typeof inst.changeBps === 'number') {
			level = formatYield(inst.last, lang, inst.precision);
			change = formatBps(inst.changeBps, lang);
			d = directionOf(inst.changeBps, 1);
		} else if (inst.assetClass === 'rate') {
			// A yield's changePct is relative ("fell 2.77%" for about −14 bp):
			// without its basis points, show the level and no move at all.
			level = formatYield(inst.last, lang, inst.precision);
			change = '';
			d = 'flat';
		} else {
			level = crossAssetLevel(inst, lang);
			change = formatPercent(inst.changePct, lang);
			d = directionOf(inst.changePct);
		}
		section.rows.push({
			symbol: inst.symbol,
			name,
			section: section.title,
			level,
			change,
			direction: d,
			// No move known: say the level only, never "unchanged".
			label: change ? instrumentLabel(name, level, change, d, lang) : `${name}, ${level}`
		});
	}
	if (e.curve) {
		const rates = sections[0];
		const level = formatNumber(e.curve.bps, lang, 1) + bpsUnit(lang);
		const change = formatBps(e.curve.changeBps, lang);
		const d = directionOf(e.curve.changeBps, 1);
		rates.rows.push({
			symbol: 'curve:5s10s',
			name: str.curve5s10s,
			section: rates.title,
			level,
			change,
			direction: d,
			label: instrumentLabel(str.curve5s10s, level, change, d, lang)
		});
	}
	return sections.filter((s) => s.rows.length > 0).map(({ title, rows }) => ({ title, rows }));
}

function story(item: MarketBriefItemVM, rank: number): StoryVM {
	return {
		rank,
		kind: item.kind,
		text: item.text,
		tickers: item.tickers,
		sourceHost: item.sourceHost,
		sourceURL: item.sourceURL ?? '',
		headline: '',
		category: '',
		why: '',
		anchor: ''
	};
}

/** The cited host, as the legacy items name it: lowercase, without "www.". */
function hostOf(url: string): string {
	if (!url) return '';
	try {
		return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
	} catch {
		return '';
	}
}

/** Tickers as the legacy items carry them: bare, upper case, each once. */
function cleanTickers(raw: string[]): string[] {
	const out = new Set<string>();
	for (const r of raw) {
		const t = r.replace(/^\$/, '').toUpperCase();
		if (t && t.length <= 10 && /^[A-Z0-9.-]+$/.test(t)) out.add(t);
	}
	return [...out];
}

/** pos: the item's place in the validated list, when the backend recorded no index. */
function narrativeStory(
	item: NarrativeItemDTO,
	rank: number,
	pos: number,
	str: EditionStrings
): StoryVM {
	const sourceHost = hostOf(item.sourceUrl);
	return {
		rank,
		kind: item.kind,
		text: item.summary,
		tickers: cleanTickers(item.tickers),
		sourceHost,
		sourceURL: sourceHost ? item.sourceUrl : '',
		headline: item.headline,
		category: Object.hasOwn(str.categories, item.category) ? str.categories[item.category] : '',
		why: item.whyItMatters,
		anchor: item.headline ? storyAnchor(item.index ?? pos) : ''
	};
}

function catalystTitle(c: CatalystDTO, str: EditionStrings): string {
	if (c.key === 'earnings' && typeof c.symbol === 'string' && c.symbol) {
		const symbol = c.symbol;
		return str.earningsTitle.replace('%s', () => symbol);
	}
	return Object.hasOwn(str.catalystTitles, c.key) ? str.catalystTitles[c.key] : c.key;
}

function catalystNote(session: unknown, str: EditionStrings): string {
	if (session === 'before_open') return str.beforeOpen;
	if (session === 'during') return str.during;
	if (session === 'after_close') return str.afterClose;
	return str.untimed;
}

function catalysts(
	e: EditionDTO | null,
	lang: string,
	str: EditionStrings
): { catalysts: CatalystVM[]; catalystsDate: string } {
	// A date that is no calendar day is no date to show: such a row is dropped.
	const known = (e?.catalysts ?? []).filter((c) => isCalendarDate(c.date));
	const timed = known.map((c) => {
		// validEdition checks key, date and zone only: a time that is not
		// "HH:MM" is no time at all.
		const at = typeof c.time === 'string' ? zonedInstant(c.date, c.time, c.timezone) : null;
		const valid = at !== null && !Number.isNaN(at.getTime());
		return {
			c,
			// A timed release is dated by its Lisbon day, as its time is shown:
			// 08:30 Tokyo is 23:30 the day before in Lisbon.
			day: valid ? zonedDate(at, LISBON) : c.date,
			at: valid ? at.getTime() : null,
			time: valid ? formatTime(at.toISOString(), LISBON, lang) : ''
		};
	});
	// In the order they happen: day by day, timed rows by their instant, then
	// the untimed ones in the backend's order (the sort is stable).
	timed.sort((a, b) => {
		if (a.day !== b.day) return a.day < b.day ? -1 : 1;
		if (a.at !== null && b.at !== null) return a.at - b.at;
		if (a.at !== null) return -1;
		if (b.at !== null) return 1;
		return 0;
	});
	const oneDate = new Set(timed.map((r) => r.day)).size === 1;
	const rows = timed.map(({ c, day, time }) => ({
		date: oneDate ? '' : formatShortDate(day, str),
		time,
		note: time ? '' : catalystNote(c.session, str),
		title: catalystTitle(c, str)
	}));
	return { catalysts: rows, catalystsDate: oneDate ? formatShortDate(timed[0].day, str) : '' };
}

function legacySources(items: MarketBriefItemVM[]): SourceVM[] {
	const seen = new Map<string, string>();
	for (const it of items) {
		if (it.sourceHost && it.sourceURL && !seen.has(it.sourceHost))
			seen.set(it.sourceHost, it.sourceURL);
	}
	return [...seen].map(([host, url]) => ({
		host,
		url,
		publisher: host,
		title: '',
		published: '',
		unverified: false
	}));
}

/** The cited sources of the edition, once per URL; the legacy host list without any. */
function sources(e: EditionDTO | null, items: MarketBriefItemVM[], lang: string): SourceVM[] {
	if (!e?.sources?.length) return legacySources(items);
	const seen = new Set<string>();
	const out: SourceVM[] = [];
	for (const s of e.sources) {
		if (seen.has(s.url)) continue;
		seen.add(s.url);
		const day = typeof s.publishedAt === 'string' ? s.publishedAt.slice(0, 10) : '';
		out.push({
			host: hostOf(s.url),
			url: s.url,
			publisher: s.publisher,
			title: typeof s.title === 'string' ? s.title : '',
			published: isCalendarDate(day) ? formatLongDate(day, lang) : '',
			unverified: s.via === 'model'
		});
	}
	return out;
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function seconds(ms: number, lang: string): string {
	return formatNumber(ms / 1000, lang, 1);
}

function provenanceVM(
	e: EditionDTO | null,
	lang: string,
	str: EditionStrings
): ProvenanceVM | null {
	const p = e?.provenance;
	if (!p || !Array.isArray(p.attempts)) return null;
	const attempts = p.attempts.map((a) =>
		[
			a.stage === 'translate' ? str.stageTranslate : str.stageWrite,
			a.model,
			a.outcome === 'ok' ? str.outcomeOk : str.outcomeFailed,
			finite(a.durationMs) ? seconds(a.durationMs, lang) + ' s' : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
	const count = (template: string, n: unknown) =>
		finite(n) && n > 0 ? [template.replace('%d', () => formatNumber(n, lang, 0))] : [];
	const dropped = p.droppedItems && Object.hasOwn(p.droppedItems, lang) ? p.droppedItems[lang] : 0;
	const lines = [
		...count(str.provWebSearches, p.webSearches),
		...(finite(p.durationMs)
			? [str.provDuration.replace('%s', () => seconds(p.durationMs, lang))]
			: []),
		...count(str.provDropped, dropped),
		...count(str.provUntranslated, p.untranslatedItems),
		...count(str.provOmitted, p.omittedAnalysis)
	];
	return { attempts, lines };
}

/** A table's own entry for a backend key; never an Object.prototype member. */
function own(table: Record<string, string>, key: unknown): string | undefined {
	return typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : undefined;
}

function missingNames(e: EditionDTO | null, str: EditionStrings): string[] {
	if (!e) return [];
	const reasons = e.quality.missingReasons;
	return e.quality.missing.map((m) => {
		const [kind, symbol] = m.split(':');
		// A key with no colon names a whole section, not a symbol (e.g. "movers").
		const name = own(str.names, symbol) ?? symbol;
		const text = !m.includes(':')
			? (own(str.missingKeys, m) ?? m)
			: kind === 'series'
				? `${name} — ${str.intradayChart}`
				: `${name} — ${str.quote}`;
		const reason = reasons ? own(str.missingReasons, own(reasons, m)) : undefined;
		return reason ? `${text} (${reason})` : text;
	});
}

/** A note template filled in one pass: backend text is never read as a pattern. */
function fill(template: string, parts: Record<string, string>): string {
	return template.replace(/%[mnt]/g, (k) => parts[k] ?? k);
}

function sessionNotes(e: EditionDTO | null, lang: string, str: EditionStrings): string[] {
	const notes: string[] = [];
	for (const s of e?.marketSessions ?? []) {
		const market = own(str.markets, s.market) ?? s.market;
		if (s.status === 'closed') {
			notes.push(fill(str.sessionNoteClosed, { '%m': market, '%n': s.name }));
		} else if (s.status === 'early_close' && s.closeAt) {
			const time = formatTime(s.closeAt, LISBON, lang);
			notes.push(fill(str.sessionNoteEarly, { '%m': market, '%t': time }));
		} else if (s.status === 'early_close') {
			notes.push(fill(str.sessionNoteEarlyNoTime, { '%m': market }));
		}
	}
	return notes;
}

export function editionPageVM(
	brief: MarketBriefVM,
	edition: EditionDTO | null,
	lang: string,
	str: EditionStrings,
	narrative: NarrativeDTO | null = null
): EditionPageVM {
	const kind = editionKind(brief.slot);
	const e = edition && edition.id ? edition : null;
	const instruments = new Map((e?.instruments ?? []).map((i) => [i.symbol, i]));
	const series = new Map((e?.series ?? []).map((s) => [s.symbol, s]));
	const ordered = orderGroups(brief.groups, kind);
	const groups: ScoreGroupVM[] = ordered.map((g) => ({
		id: g.id,
		title: g.title,
		cards: g.rows.map((row) =>
			scorecard(row, instruments.get(row.symbol), series.get(row.symbol), lang, str)
		)
	}));

	let headline = '';
	const lead = ordered[0];
	if (lead) {
		const tone = direction(lead.tone);
		const movers: { name: string; pct: number }[] = [];
		for (const row of lead.rows) {
			const inst = instruments.get(row.symbol);
			const pct = inst ? inst.changePct : legacyPct(row.change, direction(row.direction));
			if (pct !== null) movers.push({ name: row.name, pct });
		}
		// The mover named must move the way the session did: in a higher close
		// the largest gainer, never a falling index ("closes higher as the
		// Nasdaq falls"). With no such row, or a mixed session, the largest
		// absolute move goes in the neutral form.
		const agreeing = movers.filter((m) => directionOf(m.pct) === tone);
		const pool = tone !== 'flat' && agreeing.length ? agreeing : movers;
		const best = pool.reduce<{ name: string; pct: number } | null>(
			(b, m) => (!b || Math.abs(m.pct) > Math.abs(b.pct) ? m : b),
			null
		);
		if (best) headline = headlineFor({ groupId: lead.id, tone, ...best }, lang);
	}

	const items = [...brief.notes, ...brief.stories];
	const earnings = brief.notes.filter((n) => n.kind === 'earnings');
	// The narrative's own stories when it has any; earnings stay legacy, so
	// they are never drawn twice.
	const told = (narrative?.items ?? [])
		.map((it, pos) => ({ it, pos }))
		.filter(({ it }) => it.kind !== 'earnings');
	let shown: StoryVM[];
	if (told.length) {
		shown = told.map(({ it, pos }, i) => narrativeStory(it, i + 1, pos, str));
	} else {
		const legacy =
			kind === 'close' ? brief.stories : brief.notes.filter((n) => n.kind === 'highlight');
		shown = legacy.map((it, i) => story(it, i + 1));
	}

	return {
		kind,
		editionName: kind === 'close' ? str.theClose : str.theOpen,
		editionId: e?.id ?? editionId(brief.tradingDateISO, brief.slot),
		revision: e?.revision ?? 0,
		dateLong: formatLongDate(brief.tradingDateISO, lang),
		headline: headline || (kind === 'close' ? str.theClose : str.theOpen),
		// The greeting is a dek only when it is a sentence, not a salutation ("Good morning,").
		dek: /[.!?]$/.test(brief.greeting) && brief.greeting.length >= 40 ? brief.greeting : '',
		publishedTime: brief.generatedAtISO ? formatTime(brief.generatedAtISO, LISBON, lang) : '',
		dataAsOfTime: e?.marketDataAsOf ? formatTime(e.marketDataAsOf, LISBON, lang) : '',
		degraded: brief.degraded,
		groups,
		chart: e ? intradayChart(e, kind, lang, str) : null,
		lead: shown[0] ?? null,
		developments: shown.slice(1),
		earnings: earnings.map((it, i) => story(it, i + 1)),
		crossAsset: e ? crossAsset(e, lang, str) : [],
		sessionNotes: sessionNotes(e, lang, str),
		sources: sources(e, items, lang),
		missing: missingNames(e, str),
		hasEdition: e !== null,
		regime: narrative?.regime ?? '',
		read: narrative?.read ?? '',
		watch: narrative?.watch ?? [],
		hasWhy: shown.some((s) => s.why !== ''),
		...catalysts(e, lang, str),
		provenance: provenanceVM(e, lang, str),
		analysisNote: narrative !== null,
		moversHTML: moversHTML(moversVM(e?.movers, narrative, lang, str, earnings.length > 0))
	};
}

export { CHART_H, CHART_W };
