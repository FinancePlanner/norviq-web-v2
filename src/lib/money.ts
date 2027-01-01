// The DS 2.0 money contract (spec § 5.4): one currency-aware formatter, proven
// by the shared golden fixtures in __fixtures__/money.json.
//
// - The currency comes from the data, never the browser or the device. A
//   missing or malformed code renders the number plus " —" (NBSP, em dash),
//   never "$".
// - The app locale picks only separators and the symbol's position.
// - Native Intl output is normalised: narrow and thin spaces become NBSP, and
//   every hyphen-minus becomes U+2212.
//
// format.ts stays the locale-free Go port; screens move onto this one by one.
// Intl.NumberFormat construction is the expensive part, so instances are
// cached per option set (the Worker has a 10 ms CPU budget).

import type { Locale } from './i18n/index.js';

export type AppLocale = Locale;

const NBSP = ' ';
const MINUS = '−';
const MISSING_CURRENCY = NBSP + '—';

export function intlLocale(l: AppLocale): 'en-US' | 'pt-PT' {
	return l === 'pt-PT' ? 'pt-PT' : 'en-US';
}

export function normalise(s: string): string {
	return s.replace(/[  ]/g, NBSP).replace(/-/g, MINUS);
}

const cache = new Map<string, Intl.NumberFormat>();

function formatter(locale: AppLocale, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
	const key = intlLocale(locale) + JSON.stringify(opts);
	let f = cache.get(key);
	if (!f) {
		f = new Intl.NumberFormat(intlLocale(locale), opts);
		cache.set(key, f);
	}
	return f;
}

/** An ISO 4217 code, upper-cased, or null when absent or malformed (Intl would throw). */
function currencyCode(currency: string | null | undefined): string | null {
	const code = (currency ?? '').trim();
	return /^[A-Za-z]{3}$/.test(code) ? code.toUpperCase() : null;
}

type Sign = 'auto' | 'exceptZero';
type Shape = 'cents' | 'mills' | 'whole' | 'compact' | 'exact';

const SHAPES: Record<Shape, Intl.NumberFormatOptions> = {
	// As many as the currency has.
	cents: {},
	mills: { minimumFractionDigits: 2, maximumFractionDigits: 3 },
	whole: { minimumFractionDigits: 0, maximumFractionDigits: 0 },
	compact: { notation: 'compact', maximumFractionDigits: 2 },
	exact: { trailingZeroDisplay: 'stripIfInteger' }
};

function format(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale,
	signDisplay: Sign,
	kind: Shape
): string {
	const code = currencyCode(currency);
	const shape = SHAPES[kind];
	if (code) {
		const f = formatter(locale, { style: 'currency', currency: code, signDisplay, ...shape });
		return normalise(f.format(value));
	}
	const f = formatter(locale, {
		style: 'decimal',
		signDisplay,
		...(kind === 'cents' || kind === 'exact'
			? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
			: shape)
	});
	return normalise(f.format(value)) + MISSING_CURRENCY;
}

/** "€124,580.42", "124 580,42 €", "48 432,05 US$". Negative values carry U+2212. */
export function money(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	return format(value, currency, locale, 'auto', 'cents');
}

/** No decimals: "€5,000", "514 €". */
export function wholeMoney(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	// Otherwise -0.4 prints as "−€0".
	const shown = Math.abs(value) < 0.5 ? 0 : value;
	return format(shown, currency, locale, 'auto', 'whole');
}

/** Cents only when there are any: "€1,300", "865,80 €". */
export function exactMoney(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	return format(value, currency, locale, 'auto', 'exact');
}

/** The price of one unit of something: cents, and below 0.10 a third decimal when it has one: "$0.079". */
export function unitPrice(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	return format(value, currency, locale, 'auto', Math.abs(value) < 0.1 ? 'mills' : 'cents');
}

/** A delta: "+€13,480.10", "−$168.78", and zero unsigned. */
export function signedMoney(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	return format(value, currency, locale, 'exceptZero', 'cents');
}

/** Tiles and axes only, never tables: "€1.24M", "48,43 mil US$". */
export function compactMoney(
	value: number,
	currency: string | null | undefined,
	locale: AppLocale
): string {
	return format(value, currency, locale, 'auto', 'compact');
}

/**
 * A fraction as a signed percent: 0.0321 → "+3.2%", 0 → "0.0%". One decimal by
 * default, two in tables (spec § 5.4).
 */
export function signedPercent(fraction: number, locale: AppLocale, digits = 1): string {
	const f = formatter(locale, {
		style: 'percent',
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		signDisplay: 'exceptZero'
	});
	return normalise(f.format(fraction));
}

/** A value already in percent points, one decimal, sign only when negative: 12.5 → "12.5%". */
export function percentPoints(value: number, locale: AppLocale): string {
	const f = formatter(locale, {
		style: 'percent',
		minimumFractionDigits: 1,
		maximumFractionDigits: 1
	});
	return normalise(f.format(value / 100));
}

/** A value in percent points, decimals only when it has them: "1%", "0,5%". */
export function plainPercent(value: number, locale: AppLocale): string {
	return normalise(
		formatter(locale, { style: 'percent', maximumFractionDigits: 2 }).format(value / 100)
	);
}

/** What stands beside a typed amount, and whether it comes first: "€", "US$". */
export function currencyUnit(
	currency: string,
	locale: AppLocale
): { symbol: string; first: boolean } {
	const code = currencyCode(currency);
	if (!code) return { symbol: currency, first: false };
	const parts = formatter(locale, { style: 'currency', currency: code }).formatToParts(1);
	return {
		symbol: parts.find(({ type }) => type === 'currency')?.value ?? code,
		first: parts[0].type === 'currency'
	};
}

/** Every way a reader may write a currency: "USD", "US$", "$". */
export function currencySigns(currency: string): string[] {
	const code = currencyCode(currency);
	if (!code) return [];
	const signs = new Set([code]);
	for (const locale of ['en', 'pt-PT'] as const)
		for (const currencyDisplay of ['symbol', 'narrowSymbol'] as const) {
			const f = formatter(locale, { style: 'currency', currency: code, currencyDisplay });
			signs.add(f.formatToParts(1).find(({ type }) => type === 'currency')?.value ?? code);
		}
	return [...signs];
}

/** How many decimals amounts in a currency have: 2 for euros, 0 for yen. */
export function currencyDigits(currency: string): number {
	const code = currencyCode(currency);
	if (!code) return 2;
	return (
		formatter('en', { style: 'currency', currency: code }).resolvedOptions()
			.maximumFractionDigits ?? 2
	);
}
