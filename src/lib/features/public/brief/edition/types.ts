// Wire types for the backend's MarketBriefEdition (GET /v1/market/brief
// ?include=edition) and the view models the editorial page renders.
//
// Local types rather than schema.d.ts: the edition is newer than the
// generated client, and these mirror the Go structs in
// norviq-backend-v2 internal/features/marketbrief/edition.go.

export interface EditionInstrumentDTO {
	symbol: string;
	name: string;
	/** index, future, rate, commodity, fx, volatility or crypto; unknown classes are ignored. */
	assetClass: string;
	region: string;
	group?: string | null;
	/** points, percent (yields) or usd_bbl. */
	unit: string;
	currency?: string | null;
	precision: number;
	last: number;
	previousClose: number;
	change: number;
	changePct: number;
	/** Yields only. A yield's changePct is relative and is never its move. */
	changeBps?: number | null;
	asOf: string;
	source: string;
	/** Day and 52-week ranges and the session's volume, when the source has them. */
	dayLow?: number | null;
	dayHigh?: number | null;
	yearLow?: number | null;
	yearHigh?: number | null;
	volume?: number | null;
	/** The market's session when it was not a normal one. */
	session?: string | null;
}

export interface EditionSeriesDTO {
	symbol: string;
	interval: string;
	timezone?: string;
	/** [unix seconds, value], oldest first. */
	points: [number, number][];
	asOf: string;
	source: string;
}

/** A market that was closed or closed early on the brief's day. */
export interface MarketSessionDTO {
	market: string;
	/** closed or early_close. */
	status: string;
	/** English, from the source ("Thanksgiving Day"). */
	name: string;
	/** RFC3339 UTC; only for a verified early-close time. */
	closeAt?: string | null;
}

export interface CurveDTO {
	name: string;
	bps: number;
	changeBps: number;
	asOf: string;
}

export interface EditionSourceDTO {
	url: string;
	title?: string;
	publisher: string;
	pageAge?: string;
	publishedAt?: string;
	via: string;
}

export interface CatalystDTO {
	key: string;
	date: string;
	time?: string;
	/** IANA zone of `time`. */
	timezone: string;
	symbol?: string;
	session?: string;
	source: string;
}

export interface ProvenanceAttemptDTO {
	model: string;
	outcome: string;
	error?: string;
	durationMs: number;
	stage?: string;
}

export interface ProvenanceDTO {
	attempts: ProvenanceAttemptDTO[];
	webSearches?: number | null;
	droppedItems?: Record<string, number>;
	untranslatedItems?: number;
	omittedAnalysis?: number;
	durationMs: number;
}

/** One US large cap in the close edition's movers block. */
export interface EditionMoverDTO {
	symbol: string;
	name: string;
	/** Last price, two decimals (USD). */
	price: number;
	/** Session change in percent, two decimals. */
	changePct: number;
	/**
	 * 0-based index into the backend's narrative `items` (the same index in
	 * every language) of the item that names this ticker with a verified
	 * source. Absent when no item does: 0 is a real index, never "none".
	 */
	catalystItem?: number;
}

/** MarketBriefEditionMovers: the session's largest US large-cap gainers and losers. */
export interface EditionMoversDTO {
	/** us_large_cap; the web shows no other universe. */
	universe: string;
	/** Newest mover quote time. */
	asOf: string;
	gainers: EditionMoverDTO[];
	losers: EditionMoverDTO[];
}

export interface EditionDTO {
	schemaVersion: number;
	id: string;
	/** open or close. */
	kind: string;
	revision: number;
	status: string;
	publishedAt: string;
	marketDataAsOf?: string | null;
	timezone: string;
	instruments: EditionInstrumentDTO[];
	series: EditionSeriesDTO[];
	quality: {
		degraded: boolean;
		model: string;
		missing: string[];
		missingReasons?: Record<string, string>;
	};
	marketSessions?: MarketSessionDTO[];
	provenance?: ProvenanceDTO;
	curve?: CurveDTO;
	sources?: EditionSourceDTO[];
	catalysts?: CatalystDTO[];
	/** Close edition only; absent when `quality.missing` has `movers`. */
	movers?: EditionMoversDTO;
}

/** The narrative as validated: every string present, '' when absent. */
export interface NarrativeItemDTO {
	kind: string;
	/** equities, rates_macro, cross_asset or policy; '' when unknown. */
	category: string;
	headline: string;
	summary: string;
	whyItMatters: string;
	tickers: string[];
	/** https only; '' otherwise. */
	sourceUrl: string;
	/**
	 * The item's position in the backend's list, before invalid items were
	 * dropped: what a mover's catalystItem points at. Absent in hand-built
	 * narratives, where the array position stands in.
	 */
	index?: number;
}

export interface NarrativeDTO {
	regime: string;
	read: string;
	watch: string[];
	items: NarrativeItemDTO[];
}

export type Direction = 'up' | 'down' | 'flat';

/** One instrument as the page shows it; every string already localized. */
export interface ScorecardVM {
	symbol: string;
	name: string;
	/** "NDX · US"; empty for legacy rows that carry no region. */
	meta: string;
	level: string;
	/** Signed absolute move ("−1,490.32"); empty when unknown (legacy briefs). */
	change: string;
	/** Signed percent ("−5.61%"), or basis points for yields ("−13.9 bp"). */
	changePct: string;
	direction: Direction;
	/** Spoken summary for screen readers: "Nasdaq 100, 25,029.33, down 5.61%". */
	label: string;
	spark: SparkVM | null;
	asOf: string;
	/** "Market closed" / "Early close"; '' on a normal session. */
	session: string;
	/** "Day 24,810.12–25,120.40"; '' unless both ends are known. */
	dayRange: string;
	/** "52-wk 19,000.00–26,300.50"; '' unless both ends are known. */
	yearRange: string;
}

export interface SparkVM {
	/** SVG path in a 0..100 × 0..32 box. */
	path: string;
	/** Baseline (previous close) y, or null when off the chart. */
	baseline: number | null;
}

export interface ScoreGroupVM {
	id: string;
	title: string;
	cards: ScorecardVM[];
}

export interface CrossAssetRowVM {
	symbol: string;
	name: string;
	section: string;
	level: string;
	change: string;
	direction: Direction;
	label: string;
}

export interface ChartSeriesVM {
	symbol: string;
	name: string;
	/** Token name for the stroke colour. */
	tone: 'line' | 'alt' | 'info';
	path: string;
	last: string;
	direction: Direction;
}

export interface IntradayChartVM {
	title: string;
	/** Chart summary for screen readers. */
	description: string;
	series: ChartSeriesVM[];
	yTicks: { y: number; label: string }[];
	xTicks: { x: number; label: string }[];
	/** y of the 0% line, or null when the range does not cross it. */
	zero: number | null;
	/** Data-table alternative: one row per sampled time. */
	table: { columns: string[]; rows: string[][] };
	timezoneLabel: string;
}

export interface StoryVM {
	rank: number;
	kind: string;
	text: string;
	tickers: string[];
	sourceHost: string;
	sourceURL: string;
	/** Narrative stories only; '' for legacy stories. */
	headline: string;
	/** The localized category label, or ''. */
	category: string;
	/** "Why it matters"; '' when absent. */
	why: string;
	/** The heading's id, the target of a mover's catalyst link; '' for legacy stories. */
	anchor: string;
}

/** One scheduled release or earnings report, in Lisbon time. */
export interface CatalystVM {
	/** "Mon 23 Nov"; '' unless the catalysts span more than one date. */
	date: string;
	/** "13:15" Lisbon; '' when the time is not fixed. */
	time: string;
	/** Shown instead of a time: the earnings session or "Time not fixed". */
	note: string;
	title: string;
}

export interface SourceVM {
	host: string;
	url: string;
	/** The publisher's name; the host for a legacy source. */
	publisher: string;
	title: string;
	/** Long date, '' when unknown. */
	published: string;
	/** True when the model named a source the search did not return. */
	unverified: boolean;
}

export interface ProvenanceVM {
	attempts: string[];
	lines: string[];
}
