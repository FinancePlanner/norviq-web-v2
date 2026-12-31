// The Dip Finder list: held or watched stocks ordered by how far each close
// sits from one reference. Stocks without a ranking are listed apart. Pure, so
// the sorting and wording rules are unit-tested.

import { format, translateLabel, type T as Tr } from '#lib/i18n/index.js';
import { percentPoints, signedPercent, type AppLocale } from '#lib/money.js';
import { cadencePrice, formatDay, zoneKind } from '#lib/features/stock/cadence/model.js';
import type { CadenceZoneKind } from '#lib/features/stock/cadence/types.js';
import type { DipAside, DipItemDTO, DipListDTO, DipModel, DipRef, DipRow } from './types.js';

export { parseScope } from '#lib/features/cadence/zones/model.js';

/** One whole sentence per reference: Portuguese words around it differ. */
const SUMMARIES: Record<DipRef, (t: Tr) => string> = {
	sma200: (t) => t('%@ of %@ are below their 200-day average'),
	sma100: (t) => t('%@ of %@ are below their 100-day average'),
	sma50: (t) => t('%@ of %@ are below their 50-day average'),
	sma10: (t) => t('%@ of %@ are below their 10-day average'),
	high52w: (t) => t('%@ of %@ are below their 52-week high'),
	d1: (t) => t('%@ of %@ fell over 1 day'),
	w1: (t) => t('%@ of %@ fell over 1 week'),
	m1: (t) => t('%@ of %@ fell over 1 month'),
	m3: (t) => t('%@ of %@ fell over 3 months'),
	m6: (t) => t('%@ of %@ fell over 6 months'),
	y1: (t) => t('%@ of %@ fell over 1 year')
};

/** References that are an earlier close, worded as a change: "Fell", "down". */
const CHANGES: ReadonlySet<DipRef> = new Set(['d1', 'w1', 'm1', 'm3', 'm6', 'y1']);

/** A distance closer to zero than this prints as 0.0% and is not "below". */
const LEVEL = 0.0005;

/** The `?ref=` value; anything unknown reads as the 200-day average. */
export function parseRef(raw: string | null | undefined): DipRef {
	return raw && isRef(raw) ? raw : 'sma200';
}

const isRef = (raw: string): raw is DipRef => Object.hasOwn(SUMMARIES, raw);

const bySymbol = (a: { symbol: string }, b: { symbol: string }) =>
	a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0;

export function dipModel(list: DipListDTO, ref: DipRef, locale: AppLocale, t: Tr): DipModel {
	const day = (iso: string | null | undefined) => translateLabel(locale, formatDay(iso));
	const listDay = day(list.asOf);
	const ranked: { item: DipItemDTO; close: number; distance: number }[] = [];
	const tooFew: DipAside[] = [];
	const old: DipAside[] = [];
	const waiting: string[] = [];

	for (const item of list.items) {
		const { symbol, status, close } = item;
		if ((status !== 'ready' && status !== 'stale') || close === undefined) {
			waiting.push(symbol);
			continue;
		}
		const aside = (note: string): DipAside => ({
			symbol,
			price: cadencePrice(close, item.currency, locale),
			note,
			href: stockHref(symbol)
		});
		if (status === 'stale') {
			old.push(aside(day(item.asOf)));
			continue;
		}
		const distance = item.distances[ref];
		if (distance === null || distance === undefined) {
			tooFew.push(aside(format(t('%@ trading days'), item.sessions)));
			continue;
		}
		ranked.push({ item, close, distance });
	}

	ranked.sort((a, b) => a.distance - b.distance || bySymbol(a.item, b.item));
	const largest = Math.max(0, ...ranked.map((r) => Math.abs(r.distance)));
	const change = CHANGES.has(ref);
	const zero = signedPercent(0, locale);
	// A figure that prints as zero has no direction.
	const say = (distance: number, printed: string) => {
		if (printed === zero) return change ? t('unchanged') : t('level');
		const size = percentPoints(Math.abs(distance) * 100, locale);
		if (change) return format(distance < 0 ? t('down %@') : t('up %@'), size);
		return format(distance < 0 ? t('%@ below') : t('%@ above'), size);
	};
	const rows = ranked.map(({ item, close, distance }): DipRow => {
		const below = distance < -LEVEL;
		const printed = signedPercent(distance, locale);
		const asOf = day(item.asOf);
		const zone: CadenceZoneKind = zoneKind(item.cadenceZone);
		const href = stockHref(item.symbol);
		return {
			symbol: item.symbol,
			name: item.name ?? '',
			price: cadencePrice(close, item.currency, locale),
			distance: printed,
			spoken: say(distance, printed),
			barShare: largest ? Math.abs(distance) / largest : 0,
			below,
			trend: item.trend,
			zone: zone === 'unknown' ? null : zone,
			asOf: asOf === listDay ? '' : asOf,
			href,
			newsHref: `${href}/news`
		};
	});
	const below = rows.filter((r) => r.below);

	return {
		asOf: listDay || null,
		summary: rows.length ? format(SUMMARIES[ref](t), below.length, rows.length) : '',
		belowTitle: change ? t('Fell') : t('Below'),
		aboveTitle: change ? t('Unchanged or up') : t('At or above'),
		below,
		above: rows.filter((r) => !r.below),
		tooFew: tooFew.sort(bySymbol),
		old: old.sort(bySymbol),
		waiting: waiting.sort(),
		isEmpty: list.items.length === 0
	};
}

const stockHref = (symbol: string) => `/portfolio/${encodeURIComponent(symbol)}`;

/** An SVG path across the box, the highest value at the top. */
export function trendPath(values: number[], width: number, height: number): string {
	if (values.length < 2) return '';
	const low = Math.min(...values);
	const span = Math.max(...values) - low;
	return values
		.map((value, i) => {
			const x = (i / (values.length - 1)) * width;
			const y = span ? height - ((value - low) / span) * height : height / 2;
			return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
		})
		.join('');
}
