// GET /v1/dips?scope=holdings|watchlist, as the server returns it, and what the
// Dip Finder page is given. Hand-written: the endpoint is not in schema.d.ts
// yet. An item's optional keys are left out of the answer, never sent as null.

import type { CadenceZoneKind } from '#lib/features/stock/cadence/types.js';

export type DipScope = 'holdings' | 'watchlist';

/** What a close is compared with: an average, the 52-week high or an earlier close. */
export type DipRef =
	'sma200' | 'sma100' | 'sma50' | 'sma10' | 'high52w' | 'd1' | 'w1' | 'm1' | 'm3' | 'm6' | 'y1';

export interface DipItemDTO {
	symbol: string;
	stockId?: string;
	name?: string;
	/** `ready`, `stale` or `waiting`; anything else reads as waiting. */
	status: string;
	/** A calendar day, `yyyy-MM-dd`. */
	asOf?: string;
	close?: number;
	currency?: string;
	/** Trading days of prices behind the figures. */
	sessions: number;
	/** Fractions: -0.156 is 15.6% below. Null or missing when there are not enough prices. */
	distances: Partial<Record<DipRef, number | null>>;
	/** Closes of the last 6 months, oldest first. */
	trend: number[];
	cadenceZone?: string;
}

export interface DipListDTO {
	/** The newest day among the items; null when none is ready. */
	asOf: string | null;
	items: DipItemDTO[];
}

// The model's texts are final: translated and formatted for the reader, so
// components print them as they are.

/** A ranked stock. */
export interface DipRow {
	symbol: string;
	/** Empty when the server knows no name. */
	name: string;
	price: string;
	/** Signed: "−15.6%". */
	distance: string;
	/** The distance in words, for a screen reader: "15.6% below", "down 12.3%". */
	spoken: string;
	/** The distance's size against the largest in the list, 0 to 1. */
	barShare: number;
	below: boolean;
	trend: number[];
	zone: CadenceZoneKind | null;
	/** The row's own day; empty when it is the list's. */
	asOf: string;
	href: string;
	newsHref: string;
}

/** A stock listed apart from the ranking. */
export interface DipAside {
	symbol: string;
	price: string;
	note: string;
	href: string;
}

export interface DipModel {
	asOf: string | null;
	/** Empty when no stock is ranked. */
	summary: string;
	/** The column over the figures: a distance, or a change over time. */
	distanceTitle: string;
	belowTitle: string;
	aboveTitle: string;
	below: DipRow[];
	above: DipRow[];
	/** No figure for the chosen comparison: a short history or missing days. */
	tooFew: DipAside[];
	/** No recent close. */
	old: DipAside[];
	waiting: string[];
	/** The answer holds no stocks. */
	isEmpty: boolean;
}
