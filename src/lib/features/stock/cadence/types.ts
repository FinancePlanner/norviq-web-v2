// GET /v1/cadence/zones/:symbol, as norviq-backend-v2's
// internal/features/cadence/dto.go returns it. Hand-written: the endpoint is
// not in schema.d.ts yet, and regenerating that file pulls in unrelated drift.
// Dates are the server's `yyyy-MM-dd` strings. Fields marked "new" arrive with
// the short-history backend change and are absent on an older server.

/** A zone as the server spells it; anything else reads as `unknown`. */
export type CadenceZoneKind =
	'x4' | 'x3' | 'x2' | 'steady' | 'extended' | 'very_extended' | 'insufficient' | 'unknown';

export type CadenceTimeframe = 'M' | 'W' | 'Q' | 'Y';

export interface CadenceZoneDTO {
	zone: string;
	/** The zone after the guards; what the page shows. */
	cappedZone: string;
	multiplier: number;
	guardReason: string | null;
	guardChecked: boolean;
	periodEnd: string;
	asOf: string;
	close: number;
	trend: number | null;
	distance: number | null;
	percentile: number | null;
	sampleCount: number;
	touchZone: string | null;
	ruleVersion: number;
	/** `valuation` or `trend`: the lens that decided `zone`. */
	basis?: string | null;
	trendZone?: string | null;
	trendPercentile?: number | null;
	valuationZone?: string | null;
	valuationPercentile?: number | null;
	/** New: a capped reading from 15 to 59 monthly samples. */
	shortHistory?: boolean;
	/** New: months of price history behind the reading. */
	historyMonths?: number;
}

export interface CadenceHistoryPointDTO {
	periodEnd: string;
	close: number;
	trend: number | null;
	zone: string;
	touchZone: string | null;
	basis?: string | null;
}

/** Prices where each zone starts; null when no price reaches it. */
export interface CadencePriceLevelsDTO {
	x4: number | null;
	x3: number | null;
	x2: number | null;
	extended: number | null;
	veryExtended: number | null;
}

export interface CadenceValuationDTO {
	asOf?: string | null;
	disagree: boolean;
	multiples: unknown[];
	priceLevels: CadencePriceLevelsDTO;
}

/** A locked timeframe (a Pro one, for a free user) carries only `locked`. */
export interface CadenceTimeframeDTO {
	locked: boolean;
	confirmed?: CadenceZoneDTO | null;
	forming?: CadenceZoneDTO | null;
	history?: CadenceHistoryPointDTO[] | null;
	valuation?: CadenceValuationDTO | null;
	/** New: where each zone starts for the current reading. */
	priceLevels?: CadencePriceLevelsDTO | null;
}

export interface CadenceStockDetailDTO {
	symbol: string;
	/** `pending` for a symbol the zones job has not covered. */
	status: string;
	/** Keyed `W`, `M`, `Q`, `Y`. */
	timeframes: Partial<Record<string, CadenceTimeframeDTO>>;
	rules?: unknown;
}

/** One symbol of GET /v1/cadence/zones?scope=…: its monthly readings. */
export interface CadenceListItemDTO {
	symbol: string;
	/** `pending` for a symbol the zones job has not covered. */
	status: string;
	confirmed: CadenceZoneDTO | null;
	forming: CadenceZoneDTO | null;
}

/** What the stock page's Cadence tab is given. */
export interface CadenceTabVM {
	detail: CadenceStockDetailDTO | null;
	/** Set when the detail could not be loaded. */
	error: string;
}

export const emptyCadenceTab = (): CadenceTabVM => ({ detail: null, error: '' });
