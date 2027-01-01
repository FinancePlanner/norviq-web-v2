// Figures the stock page derives from raw API values. Pure.

import {
	compactMoney,
	intlLocale,
	money,
	normalise,
	signedMoney,
	signedPercent,
	type AppLocale
} from '#lib/money.js';

// What a US listing trades in. Neither the profile's currency nor the quote's (a
// copy of it) is the trading currency: it is the currency of the company's reports.
export const PRICE_CURRENCY = 'USD';

// No exchange suffix; a dot only before share class A or B. The API's own rule.
const US_LISTING = /^[^.:]+(\.[AB])?$/;

/**
 * The currency of a stock's prices, and of those typed for it: dollars for a US
 * listing, unknown for any other, whose figures then name none.
 */
export function priceCurrency(symbol: string): string | null {
	return US_LISTING.test(symbol.trim().toUpperCase()) ? PRICE_CURRENCY : null;
}

/**
 * The currency of a figure the API works out of a company's accounts: dollars when
 * those are, else unknown, because some of its inputs are then in dollars all the same.
 */
export function workedOutIn(reports: string | null | undefined): string | null {
	return reports === PRICE_CURRENCY ? PRICE_CURRENCY : null;
}

export interface Holding {
	shares: number;
	buyPrice: number;
	/** What the buy price was entered in; missing or null when unset. */
	currency?: string | null;
	buyDate?: string | null;
}

/** A change as it is printed, with the direction its text shows. */
export interface ChangeVM {
	text: string;
	direction: 'up' | 'down' | 'flat';
}

/**
 * A change in money, in percent (a fraction), or in both: "−$2.58 (−1.84%)"; null
 * when neither is known. An amount in an unknown currency is left out when there is
 * a percentage.
 */
export function changeOf(
	amount: number | null,
	fraction: number | null,
	currency: string | null,
	locale: AppLocale,
	digits = 2
): ChangeVM | null {
	const value = fraction ?? amount;
	if (value === null) return null;
	const percent = fraction === null ? null : signedPercent(fraction, locale, digits);
	const inMoney =
		amount === null || (currency === null && percent !== null)
			? null
			: signedMoney(amount, currency, locale);
	const text = inMoney && percent ? `${inMoney} (${percent})` : (inMoney ?? percent ?? '');
	// "0.00%" and "−$0.00" are no move, whatever is behind the last decimal.
	const flat = !/[1-9]/.test(text);
	return { text, direction: flat ? 'flat' : value > 0 ? 'up' : 'down' };
}

// Codes for a hundredth of a unit, as the API stores and reads them. Matched on the
// code as entered: upper-cased, as money() does it, 'GBp' (pence) reads as pounds.
const HUNDREDTHS = new Map([
	['GBX', 'GBP'],
	['GBp', 'GBP'],
	['ZAc', 'ZAR'],
	['ILA', 'ILS']
]);

/** A holding's currency code as its major unit, and how many of the code make one. */
function majorUnit(code: string | null | undefined): { currency: string; per: number } {
	const entered = code?.trim() ?? '';
	const major = HUNDREDTHS.get(entered);
	if (major) return { currency: major, per: 100 };
	return { currency: entered.toUpperCase() || PRICE_CURRENCY, per: 1 };
}

/** A price as the API sends it, or null: it answers 0 for a stock it has no price for. */
export function knownPrice(price: number | null | undefined): number | null {
	return price != null && price > 0 ? price : null;
}

/** The share price and the holding's money, for the page load and the quote refresh. */
export function priceFigures(
	symbol: string,
	price: number | null,
	holding: Holding | null,
	locale: AppLocale
) {
	const priceIn = priceCurrency(symbol);
	const currentPrice = price == null ? '—' : money(price, priceIn, locale);
	if (!holding) return { price, currentPrice, position: null };
	const { currency: paid, per } = majorUnit(holding.currency);
	const cost = (holding.shares * holding.buyPrice) / per;
	// Bought in another currency, it is a different listing, and its share count does
	// not fit this price (one TSM receipt is five shares).
	const value = price != null && paid === priceIn ? holding.shares * price : null;
	return {
		price,
		currentPrice,
		position: {
			boughtAt: {
				price: holding.buyPrice / per,
				currency: paid,
				date: (holding.buyDate ?? '').slice(0, 10)
			},
			buyPrice: money(holding.buyPrice / per, paid, locale),
			costBasis: money(cost, paid, locale),
			positionValue: value === null ? '—' : money(value, priceIn, locale),
			positionGain:
				value === null
					? null
					: changeOf(value - cost, cost > 0 ? (value - cost) / cost : null, priceIn, locale)
		}
	};
}

// The names the profile gives US venues. 'NYSE EURONEXT' and 'NASDAQ OMX' are not.
const US_EXCHANGE =
	/^(NEW YORK STOCK EXCHANGE|NASDAQ (NMS|GLOBAL|CAPITAL)\b|NYSE (MKT|ARCA|AMERICAN)\b)/;

/** A US listing has its market cap in dollars, any other in the profile's currency. */
export function marketCapCurrency(profile: {
	currency?: string | null;
	exchange?: string | null;
}): string | null {
	const exchange = (profile.exchange ?? '').trim().toUpperCase();
	return US_EXCHANGE.test(exchange) ? PRICE_CURRENCY : (profile.currency ?? null);
}

// The names people use for the US venues, in place of the profile's.
const EXCHANGES: [RegExp, string][] = [
	[/^NEW YORK STOCK EXCHANGE/, 'NYSE'],
	[/^NASDAQ (NMS|GLOBAL|CAPITAL)\b/, 'Nasdaq'],
	[/^NYSE ARCA\b/, 'NYSE Arca'],
	[/^NYSE (MKT|AMERICAN)\b/, 'NYSE American']
];

/** "Nasdaq" for "NASDAQ NMS - GLOBAL MARKET"; any other venue as the profile spells it. */
export function exchangeName(raw: string | null | undefined): string {
	const name = (raw ?? '').trim();
	return EXCHANGES.find(([venue]) => venue.test(name.toUpperCase()))?.[1] ?? name;
}

/** "United States" for the profile's "US"; anything that is no country code as it is. */
export function countryName(code: string | null | undefined, locale: AppLocale): string {
	const country = (code ?? '').trim();
	if (!/^[A-Z]{2}$/.test(country)) return country;
	return new Intl.DisplayNames(intlLocale(locale), { type: 'region' }).of(country) ?? country;
}

/** Shares outstanding as the profile sends them, in millions: "12.29B". */
export function shareCountText(millions: number | null | undefined, locale: AppLocale): string {
	if (millions == null) return '';
	const compact = new Intl.NumberFormat(intlLocale(locale), {
		notation: 'compact',
		maximumFractionDigits: 2
	});
	return normalise(compact.format(millions * 1_000_000));
}

/** Market cap as the profile sends it, in millions. */
export function marketCapText(
	millions: number | null,
	currency: string | null,
	locale: AppLocale
): string {
	return millions == null ? '—' : compactMoney(millions * 1_000_000, currency, locale);
}

/** A copy of the daily bars, newest day first: the API does not promise an order. */
export function newestFirst<T extends { date: string }>(bars: T[]): T[] {
	return [...bars].sort((a, b) => b.date.localeCompare(a.date));
}
