// Everything the Cadence tab and its share card show for one stock and one
// timeframe, worked out from the server's detail. A port of iOS's
// CadenceStockTabModel / CadenceZoneStyle / CadenceZoneChart rules, plus the
// short-history copy. Pure (no Date in local time, no DOM), so the copy rules
// are unit-tested and the page and the PNG card share one geometry.

import { intlLocale, money, type AppLocale } from '#lib/money.js';
import type {
	CadencePriceLevelsDTO,
	CadenceStockDetailDTO,
	CadenceTimeframe,
	CadenceTimeframeDTO,
	CadenceZoneDTO,
	CadenceZoneKind
} from './types.js';

// MARK: Zones

/** Monthly first: it is the free one. */
export const TIMEFRAMES: readonly CadenceTimeframe[] = ['M', 'W', 'Q', 'Y'];

export function timeframeTitle(tf: string): string {
	switch (tf) {
		case 'W':
			return 'Week';
		case 'Q':
			return 'Quarter';
		case 'Y':
			return 'Year';
		default:
			return 'Month';
	}
}

/** "Monthly", for the share card's title line. */
export function timeframeAdverb(tf: string): string {
	switch (tf) {
		case 'W':
			return 'Weekly';
		case 'Q':
			return 'Quarterly';
		case 'Y':
			return 'Yearly';
		default:
			return 'Monthly';
	}
}

const kinds = new Map<string, CadenceZoneKind>(
	(['x4', 'x3', 'x2', 'steady', 'extended', 'very_extended', 'insufficient'] as const).map((k) => [
		k,
		k
	])
);

/** `unknown` absorbs any zone a newer server adds. */
export function zoneKind(raw: string | null | undefined): CadenceZoneKind {
	return kinds.get(raw ?? '') ?? 'unknown';
}

export interface ZoneStyle {
	/** The zone word. Zones always show their word, never colour alone. */
	title: string;
	/** The CSS colour token (design/tokens.json, color.cadence.*). */
	cssVar: string;
	/** 4x and 3x only. Gold is emphasis here, not profit. */
	isGolden: boolean;
}

/** Pass the reading's `cappedZone`, never `zone`: a guarded stock must not show a zone the guard took away. */
export function zoneStyle(kind: CadenceZoneKind): ZoneStyle {
	switch (kind) {
		case 'x4':
			return { title: '4x', cssVar: '--color-cadence-x4', isGolden: true };
		case 'x3':
			return { title: '3x', cssVar: '--color-cadence-x3', isGolden: true };
		case 'x2':
			return { title: '2x', cssVar: '--color-cadence-x2', isGolden: false };
		case 'steady':
			return { title: 'Steady', cssVar: '--color-cadence-steady', isGolden: false };
		case 'extended':
			return { title: 'Extended', cssVar: '--color-cadence-extended', isGolden: false };
		case 'very_extended':
			return { title: 'Very extended', cssVar: '--color-cadence-very-extended', isGolden: false };
		default:
			return { title: 'Not enough history', cssVar: '--color-cadence-steady', isGolden: false };
	}
}

const unranked = (k: CadenceZoneKind) => k === 'insufficient' || k === 'unknown';

// MARK: Dates

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Day {
	year: number;
	month: number;
	day: number;
}

/**
 * A server `yyyy-MM-dd` as its calendar parts. Never `new Date(string)` in
 * local time: the Worker runs in UTC and the browser does not, so a month-end
 * would show as the day before west of UTC and hydration would mismatch.
 */
export function parseDay(s: string | null | undefined): Day | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
	if (!m) return null;
	const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	return { year, month, day };
}

/** "18 Dec 2026"; empty for a date that does not parse. */
export function formatDay(s: string | null | undefined): string {
	const d = parseDay(s);
	return d ? `${d.day} ${MONTHS[d.month - 1]} ${d.year}` : '';
}

/** "Dec 2026". */
export function formatMonth(s: string | null | undefined): string {
	const d = parseDay(s);
	return d ? `${MONTHS[d.month - 1]} ${d.year}` : '';
}

/** Days since the epoch, for the chart's x scale. */
function dayNumber(d: Day): number {
	return Date.UTC(d.year, d.month - 1, d.day) / 86_400_000;
}

// MARK: Prices

/**
 * A price in the quote's currency, or a plain number when the currency is
 * unknown (never a guessed "$", and not money()'s missing-currency mark).
 */
export function cadencePrice(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	if (/^[A-Za-z]{3}$/.test((currency ?? '').trim())) return money(value, currency, locale);
	return new Intl.NumberFormat(intlLocale(locale), {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	}).format(value);
}

// MARK: Copy

/** Months of listing before Cadence places a stock. */
export const HISTORY_FLOOR_MONTHS = 24;

export const cadenceCopy = {
	disclaimer: 'Norviq is a planning and organization tool. Not financial advice.',
	cardFooter: "Cadence ranks price against the stock's own history. Not financial advice.",
	notCoveredTitle: (symbol: string) => `Cadence hasn't read ${symbol} yet`,
	notCoveredHeld: (symbol: string) =>
		`Cadence has no price history for ${symbol} yet. Prices are fetched once a day, and the reading follows within 6 hours.`,
	watchlistPrompt:
		'Cadence reads the stocks you hold or watch, every 6 hours. Add this one to your watchlist and Cadence reads it at the next update.',
	watchlistAdded:
		'On your watchlist. Zones appear after the next update, once there is enough price history.',
	watchlistFailed: "Couldn't add it. Try again.",
	lockedTitle: 'Part of Pro',
	lockedBody: 'Weekly, quarterly and yearly zones come with Pro. The monthly zone stays free.',
	updatingTitle: 'Updating your plan',
	updatingBody: 'Your Pro timeframes are on their way. Try again in a moment.',
	noReadingTitle: 'No reading yet',
	noReadingBody: 'This timeframe needs more price history before Cadence can place it.',
	// Always plural, as on iOS: a reading needs a 10-month trend first.
	underFloor: (symbol: string, months: number) =>
		`${symbol} has ${months} months of price history. Cadence places a stock after ${HISTORY_FLOOR_MONTHS}.`,
	chartEmpty: 'Not enough price history to draw yet.',
	errorTitle: "Couldn't load Cadence",
	shortHistory: 'Short history'
} as const;

// MARK: Model

export type CadenceState =
	/** The zones job hasn't read this symbol. */
	| 'notCovered'
	/** A Pro timeframe for a free user. */
	| 'locked'
	/** A Pro user, but the answer still says locked. */
	| 'updatingPlan'
	/**
	 * Covered, but no reading for this timeframe yet, or a monthly one on too
	 * little history to place (see `noReadingBody`). Any other unranked
	 * reading is `ready` and shows the "Not enough history" badge, as on iOS.
	 */
	| 'noReading'
	| 'ready';

export interface CadenceHeadline {
	/** From `cappedZone`: the guard decides the badge and the gold. */
	kind: CadenceZoneKind;
	/**
	 * What the zone word means: "High against its own price trend". Empty when
	 * unranked, and when a guard moved the zone (the guard note explains that).
	 */
	explanation: string;
	/** "Lower than 64% of the last 15 years against its price trend"; empty when unranked. */
	comparison: string;
	/** "Based on price trend · As of 18 Dec 2026 · Short history". */
	basisLine: string;
	/** "Last month closed in 2x" when the forming zone differs. */
	previousNote: string;
	/** The reading's `asOf`, as "18 Dec 2026". */
	asOf: string;
	close: number;
	isGolden: boolean;
	shortHistory: boolean;
	guardNote: string;
	guardUncheckedNote: string;
}

export interface CadenceLevel {
	kind: CadenceZoneKind;
	price: number;
	/** Extended and Very extended start above their price; the others below. */
	isUpper: boolean;
}

export interface CadenceChartPoint {
	periodEnd: string;
	/** Days since the epoch. */
	day: number;
	close: number;
	zone: CadenceZoneKind;
}

export interface CadenceTabModel {
	symbol: string;
	timeframe: string;
	state: CadenceState;
	headline: CadenceHeadline | null;
	levels: CadenceLevel[];
	chartPoints: CadenceChartPoint[];
	/** The body of the "No reading yet" card. */
	noReadingBody: string;
	/** A ready reading in a real zone: the only kind the share card draws. */
	shareable: boolean;
}

/** Valuation ranks against 10 years of month-ends; trend against 15 years. */
const VALUATION_YEARS = 10;
const TREND_YEARS = 15;

export function cadenceTabModel(
	detail: CadenceStockDetailDTO,
	timeframe: string,
	opts: { isPro?: boolean } = {}
): CadenceTabModel {
	const symbol = detail.symbol.toUpperCase();
	const tf = detail.timeframes?.[timeframe];
	const reading = tf?.forming ?? tf?.confirmed ?? null;
	const kind = reading ? zoneKind(reading.cappedZone) : 'unknown';

	// A monthly reading under the floor says how much history there is; that
	// sentence beats a "Not enough history" badge on an empty chart. An
	// insufficient reading on more history than the floor (a gap in the
	// prices), or on a server that doesn't send `historyMonths`, keeps the
	// badge: the sentence would contradict itself. iOS's rule exactly.
	const months = reading?.historyMonths;
	const underFloorMonths =
		timeframe === 'M' &&
		kind === 'insufficient' &&
		typeof months === 'number' &&
		months < HISTORY_FLOOR_MONTHS
			? months
			: null;

	let state: CadenceState;
	if (detail.status === 'pending') state = 'notCovered';
	else if (tf?.locked === true) state = opts.isPro ? 'updatingPlan' : 'locked';
	else if (!reading || underFloorMonths !== null) state = 'noReading';
	else state = 'ready';

	const base: CadenceTabModel = {
		symbol,
		timeframe,
		state,
		headline: null,
		levels: [],
		chartPoints: [],
		noReadingBody: '',
		shareable: false
	};
	if (state === 'noReading') {
		base.noReadingBody =
			underFloorMonths !== null
				? cadenceCopy.underFloor(symbol, underFloorMonths)
				: cadenceCopy.noReadingBody;
	}
	if (state !== 'ready' || !tf || !reading) return base;

	const isValuation = reading.basis === 'valuation';
	return {
		...base,
		// An unranked or unknown zone has nothing to share.
		shareable: !unranked(kind),
		headline: headline(reading, tf.forming ? (tf.confirmed ?? null) : null, timeframe, isValuation),
		// The timeframe's own levels belong to the current reading. An older
		// server sends levels only inside the valuation, and those are valuation
		// prices: under a trend reading they could contradict the badge.
		levels: levels(tf.priceLevels ?? (isValuation ? tf.valuation?.priceLevels : null) ?? null),
		chartPoints: chartPoints(tf)
	};
}

function headline(
	reading: CadenceZoneDTO,
	confirmed: CadenceZoneDTO | null,
	timeframe: string,
	isValuation: boolean
): CadenceHeadline {
	const kind = zoneKind(reading.cappedZone);
	const raw = zoneKind(reading.zone);
	const shortHistory = reading.shortHistory === true;
	const asOf = formatDay(reading.asOf);
	const basis = isValuation ? 'On valuation' : 'Based on price trend';
	const confirmedKind = confirmed ? zoneKind(confirmed.cappedZone) : kind;
	return {
		kind,
		explanation: reading.percentile != null && kind === raw ? explanation(kind, isValuation) : '',
		comparison: comparison(reading, timeframe, isValuation),
		basisLine: [basis, asOf ? `As of ${asOf}` : '', shortHistory ? cadenceCopy.shortHistory : '']
			.filter(Boolean)
			.join(' · '),
		previousNote: confirmedKind !== kind ? closedIn(zoneStyle(confirmedKind).title, timeframe) : '',
		asOf,
		close: reading.close,
		isGolden: zoneStyle(kind).isGolden,
		shortHistory,
		// The server names a guard whenever it fires, even when the zone was
		// already Steady or above; the note belongs only where it held the zone.
		guardNote: kind !== raw && reading.guardReason ? guardNote(reading.guardReason) : '',
		guardUncheckedNote:
			!reading.guardChecked && (raw === 'x4' || raw === 'x3' || raw === 'x2')
				? "The revenue and free cash flow check couldn't run for this stock."
				: ''
	};
}

/**
 * iOS's wording exactly. Names the lens every time: a stock at a record price
 * can still be low against its trend, so a bare "low" would mislead.
 */
function explanation(kind: CadenceZoneKind, isValuation: boolean): string {
	const lens = isValuation ? 'against its own past valuation' : 'against its own price trend';
	switch (kind) {
		case 'x4':
			return `Very low ${lens}`;
		case 'x3':
			return `Low ${lens}`;
		case 'x2':
			return `A little low ${lens}`;
		case 'steady':
			return 'In its usual range';
		case 'extended':
			return `High ${lens}`;
		case 'very_extended':
			return `Very high ${lens}`;
		default:
			return '';
	}
}

/** Weekly readings rank week-ends; the rest rank month-ends. */
function years(sampleCount: number, timeframe: string, cap: number): number {
	const perYear = timeframe === 'W' ? 52 : 12;
	// Rounded: a full window holds one sample fewer than whole years.
	return Math.max(1, Math.min(cap, Math.round(sampleCount / perYear)));
}

/** A share as a whole percent, 100 only when it is exactly all. */
function percent(share: number): number {
	return share >= 1 ? 100 : Math.min(99, Math.round(share * 100));
}

function comparison(reading: CadenceZoneDTO, timeframe: string, isValuation: boolean): string {
	const p = reading.percentile;
	if (p == null) return '';
	const lens = isValuation ? 'on valuation' : 'against its price trend';
	let window: string;
	if (reading.shortHistory === true) {
		// Monthly only: the stock's whole listing, not a fixed window.
		const months = reading.historyMonths ?? reading.sampleCount;
		window = `its ${(months / 12).toFixed(1)} years of history`;
	} else {
		const n = years(reading.sampleCount, timeframe, isValuation ? VALUATION_YEARS : TREND_YEARS);
		window = `the last ${n} ${n === 1 ? 'year' : 'years'}`;
	}
	if (p < 0.5) {
		// Only the very bottom is "lowest": a near-bottom rank that rounds to
		// 100 says 99.
		return p === 0
			? `Lowest of ${window} ${lens}`
			: `Lower than ${percent(1 - p)}% of ${window} ${lens}`;
	}
	return p === 1
		? `Highest of ${window} ${lens}`
		: `Higher than ${percent(p)}% of ${window} ${lens}`;
}

export function closedIn(zone: string, timeframe: string): string {
	switch (timeframe) {
		case 'W':
			return `Last week closed in ${zone}`;
		case 'Q':
			return `Last quarter closed in ${zone}`;
		case 'Y':
			return `Last year closed in ${zone}`;
		default:
			return `Last month closed in ${zone}`;
	}
}

/** Guard keys are fixed server strings; never show one raw. */
function guardNote(reason: string): string {
	switch (reason) {
		case 'fundamentals_weakening':
			return 'Held at Steady: revenue and free cash flow are both falling.';
		case 'above_bull_range':
			return 'Held at Steady: the price is above your bull case.';
		default:
			return 'Held at Steady by a safety check.';
	}
}

function levels(l: CadencePriceLevelsDTO | null): CadenceLevel[] {
	if (!l) return [];
	const rows: [CadenceZoneKind, number | null | undefined, boolean][] = [
		['x4', l.x4, false],
		['x3', l.x3, false],
		['x2', l.x2, false],
		['extended', l.extended, true],
		['very_extended', l.veryExtended, true]
	];
	return rows.flatMap(([kind, price, isUpper]) =>
		typeof price === 'number' && Number.isFinite(price) && price > 0
			? [{ kind, price, isUpper }]
			: []
	);
}

function chartPoints(tf: CadenceTimeframeDTO): CadenceChartPoint[] {
	// History carries the raw zone; the periods of the current readings show
	// their capped zone, as the headline does.
	const capped = new Map<string, CadenceZoneKind>();
	for (const r of [tf.confirmed, tf.forming]) {
		if (r) capped.set(r.periodEnd, zoneKind(r.cappedZone));
	}
	const out: CadenceChartPoint[] = [];
	for (const point of tf.history ?? []) {
		const d = parseDay(point.periodEnd);
		if (!d || !Number.isFinite(point.close)) continue;
		out.push({
			periodEnd: point.periodEnd,
			day: dayNumber(d),
			close: point.close,
			zone: capped.get(point.periodEnd) ?? zoneKind(point.zone)
		});
	}
	return out.sort((a, b) => a.day - b.day);
}

// MARK: Levels as text

/** "2x below $55.10", "Extended above $90.00". */
export function levelText(level: CadenceLevel, price: string): string {
	return `${zoneStyle(level.kind).title} ${level.isUpper ? 'above' : 'below'} ${price}`;
}

/** The share card's levels: the three nearest the close, in ladder order. */
export function nearestLevels(all: CadenceLevel[], close: number, max = 3): CadenceLevel[] {
	const keep = new Set(
		[...all].sort((a, b) => Math.abs(a.price - close) - Math.abs(b.price - close)).slice(0, max)
	);
	return all.filter((l) => keep.has(l));
}

/** "RKLB · Monthly · 18 Dec 2026". */
export function shareTitle(model: CadenceTabModel): string {
	return [model.symbol, timeframeAdverb(model.timeframe), model.headline?.asOf ?? '']
		.filter(Boolean)
		.join(' · ');
}

// MARK: Chart geometry

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface ChartGeometry {
	/** The close line, one [x, y] per point. */
	line: [number, number][];
	/** Each period's tint, from the previous point to its own close. */
	bands: { x: number; width: number; zone: CadenceZoneKind }[];
	/** Dashed lines where each zone starts today. */
	levels: { y: number; level: CadenceLevel; labelled: boolean }[];
	xTicks: { x: number; label: string }[];
	yTicks: { y: number; value: number }[];
}

/** A level further than this from the price range is left out, so the price line is not squashed flat. */
const LEVEL_REACH = 0.3;
/** Labels closer than this share of the chart's height would overlap. */
const LABEL_GAP = 0.08;

/**
 * The levels that keep a label. Walking outwards from the price (lower zones
 * down, upper zones up), a level too close to the last labelled one keeps its
 * line but loses its label: the zone nearer the price wins.
 */
export function labelledKinds(all: CadenceLevel[], span: number): CadenceZoneKind[] {
	if (!(span > 0)) return [];
	const minGap = span * LABEL_GAP;
	const thin = (ordered: CadenceLevel[]) => {
		const kept: CadenceLevel[] = [];
		for (const level of ordered) {
			const last = kept.at(-1);
			if (!last || Math.abs(last.price - level.price) >= minGap) kept.push(level);
		}
		return kept;
	};
	const lower = thin(all.filter((l) => !l.isUpper).sort((a, b) => b.price - a.price));
	const upper = thin(all.filter((l) => l.isUpper).sort((a, b) => a.price - b.price));
	return [...lower, ...upper].sort((a, b) => a.price - b.price).map((l) => l.kind);
}

function niceStep(span: number, count: number): number {
	const rough = span / count;
	const pow = 10 ** Math.floor(Math.log10(rough));
	const unit = rough / pow;
	return (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10) * pow;
}

/** Null under two points: there is no line to draw. */
export function chartGeometry(
	points: CadenceChartPoint[],
	all: CadenceLevel[],
	plot: Box,
	maxXTicks = 5
): ChartGeometry | null {
	if (points.length < 2) return null;
	const closes = points.map((p) => p.close);
	const lo = Math.min(...closes);
	const hi = Math.max(...closes);
	const visible = all.filter(
		(l) => l.price >= lo * (1 - LEVEL_REACH) && l.price <= hi * (1 + LEVEL_REACH)
	);
	const low = Math.min(lo, ...visible.map((l) => l.price));
	const high = Math.max(hi, ...visible.map((l) => l.price));
	const pad = Math.max((high - low) * 0.06, high * 0.01);
	const yMin = Math.max(0, low - pad);
	const yMax = high + pad;
	const ySpan = yMax - yMin || 1;

	const first = points[0].day;
	const days = points.at(-1)!.day - first || 1;
	const x = (day: number) => plot.x + ((day - first) / days) * plot.width;
	const y = (value: number) => plot.y + plot.height - ((value - yMin) / ySpan) * plot.height;

	// Steady and unranked periods stay untinted: only zones that change the
	// contribution draw the eye.
	const bands: ChartGeometry['bands'] = [];
	for (let i = 1; i < points.length; i++) {
		const zone = points[i].zone;
		if (zone === 'steady' || unranked(zone)) continue;
		const x0 = x(points[i - 1].day);
		bands.push({ x: x0, width: x(points[i].day) - x0, zone });
	}

	const labelled = new Set(labelledKinds(visible, ySpan));

	// Years for long histories; under two years years would repeat, and under
	// four months so would months.
	const label = (p: CadenceChartPoint): string => {
		const d = parseDay(p.periodEnd)!;
		if (days > 730) return String(d.year);
		if (days > 120) return `${MONTHS[d.month - 1]} ${String(d.year % 100).padStart(2, '0')}`;
		return `${d.day} ${MONTHS[d.month - 1]}`;
	};
	let candidates: { x: number; label: string }[] = [];
	for (let i = 1; i < points.length; i++) {
		const text = label(points[i]);
		if (text !== label(points[i - 1])) candidates.push({ x: x(points[i].day), label: text });
	}
	// A tick at the left edge has a label that is cut off or runs into the next.
	candidates = candidates.filter((t) => t.x - plot.x >= plot.width * 0.06);
	const stride = Math.max(1, Math.ceil(candidates.length / maxXTicks));
	// Counted from the newest, so the latest label always stays.
	const xTicks = candidates.filter((_, i) => (candidates.length - 1 - i) % stride === 0);

	const step = niceStep(ySpan, 3);
	const yTicks: ChartGeometry['yTicks'] = [];
	for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) {
		yTicks.push({ y: y(v), value: Number(v.toPrecision(12)) });
	}

	return {
		line: points.map((p) => [x(p.day), y(p.close)]),
		bands,
		levels: visible.map((level) => ({
			y: y(level.price),
			level,
			labelled: labelled.has(level.kind)
		})),
		xTicks,
		yTicks
	};
}

/** What the chart says to a screen reader, in place of its marks. */
export function chartSummary(model: CadenceTabModel, price: (v: number) => string): string {
	const first = model.chartPoints[0];
	const last = model.chartPoints.at(-1);
	if (!first || !last) return '';
	const parts = [
		`Price history since ${formatMonth(first.periodEnd)}. Last close ${price(last.close)}, in ${zoneStyle(last.zone).title}.`
	];
	for (const l of model.levels) parts.push(levelText(l, price(l.price)) + '.');
	return parts.join(' ');
}
