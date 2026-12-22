// The Cadence zones list: held or watched symbols grouped by the zone they
// sit in now, deepest first. Symbols without a reading are listed apart.
// Same rules as iOS's CadenceZonesModel.

import { closedIn, zoneKind, zoneStyle } from '#lib/features/stock/cadence/model.js';
import type { CadenceListItemDTO, CadenceZoneKind } from '#lib/features/stock/cadence/types.js';

export type CadenceScope = 'holdings' | 'watchlist';

/** The `?scope=` value; anything but `watchlist` reads as holdings (the API 400s on others). */
export function parseScope(raw: string | null | undefined): CadenceScope {
	return raw === 'watchlist' ? 'watchlist' : 'holdings';
}

export interface CadenceZoneRow {
	symbol: string;
	/** From `cappedZone`: a guarded stock never shows the zone the guard took away. */
	kind: CadenceZoneKind;
	close: number;
	basisLabel: string;
	/** "Last month closed in 2x" when it closed in another zone; empty otherwise. */
	note: string;
	href: string;
}

export interface CadenceZoneSection {
	kind: CadenceZoneKind;
	title: string;
	/** 4x and 3x: the header gets the gold. */
	isGolden: boolean;
	rows: CadenceZoneRow[];
}

export interface CadenceZonesModel {
	sections: CadenceZoneSection[];
	/** Symbols the zones job has not read yet, sorted. */
	pending: string[];
	isEmpty: boolean;
}

/** Unknown zones (from a newer server) join "Not enough history". */
const ORDER: CadenceZoneKind[] = [
	'x4',
	'x3',
	'x2',
	'steady',
	'extended',
	'very_extended',
	'insufficient'
];

const bySymbol = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function cadenceZonesModel(items: CadenceListItemDTO[]): CadenceZonesModel {
	const grouped = new Map<CadenceZoneKind, CadenceZoneRow[]>();
	const pending: string[] = [];
	for (const item of items) {
		const reading = item.forming ?? item.confirmed;
		if (item.status === 'pending' || !reading) {
			pending.push(item.symbol);
			continue;
		}
		const raw = zoneKind(reading.cappedZone);
		const kind: CadenceZoneKind = raw === 'unknown' ? 'insufficient' : raw;
		let note = '';
		if (item.forming && item.confirmed) {
			const closed = zoneKind(item.confirmed.cappedZone);
			if (closed !== raw) note = closedIn(zoneStyle(closed).title, 'M');
		}
		const rows = grouped.get(kind) ?? [];
		rows.push({
			symbol: item.symbol,
			kind,
			close: reading.close,
			basisLabel: reading.basis === 'valuation' ? 'On valuation' : 'Based on price trend',
			note,
			href: `/portfolio/${encodeURIComponent(item.symbol)}/cadence`
		});
		grouped.set(kind, rows);
	}
	const sections = ORDER.flatMap((kind) => {
		const rows = grouped.get(kind);
		if (!rows?.length) return [];
		const style = zoneStyle(kind);
		rows.sort((a, b) => bySymbol(a.symbol, b.symbol));
		return [{ kind, title: style.title, isGolden: style.isGolden, rows }];
	});
	pending.sort(bySymbol);
	return { sections, pending, isEmpty: sections.length === 0 && pending.length === 0 };
}
