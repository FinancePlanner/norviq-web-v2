// Figures the stock page derives from raw API values. Pure.

import { compactMoney, money, type AppLocale } from '#lib/money.js';

// Prices exist for US listings only, so a price is always in dollars. Neither the
// profile's currency nor the quote's (a copy of it) is the trading currency: it
// is the currency of the company's reports.
export const PRICE_CURRENCY = 'USD';

// No exchange suffix; a dot only before share class A or B. The API's own rule.
const US_LISTING = /^[^.:]+(\.[AB])?$/;

/**
 * The currency of a price typed for or listed beside a stock: dollars for a US
 * listing, unknown for any other, whose figures then name none.
 */
export function priceCurrency(symbol: string): string | null {
	return US_LISTING.test(symbol.trim().toUpperCase()) ? PRICE_CURRENCY : null;
}

export interface Holding {
	shares: number;
	buyPrice: number;
	/** What the buy price was entered in; missing or null when unset. */
	currency?: string | null;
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

/** The share price and the holding's money, for the page load and the quote refresh. */
export function priceFigures(price: number | null, holding: Holding | null, locale: AppLocale) {
	const currentPrice = price == null ? 'Pending' : money(price, PRICE_CURRENCY, locale);
	if (!holding) return { currentPrice, position: null };
	const { currency: paid, per } = majorUnit(holding.currency);
	return {
		currentPrice,
		position: {
			boughtAt: { price: holding.buyPrice / per, currency: paid },
			buyPrice: money(holding.buyPrice / per, paid, locale),
			costBasis: money((holding.shares * holding.buyPrice) / per, paid, locale),
			// Bought in another currency, it is a different listing, and its share
			// count does not fit this price (one TSM receipt is five shares).
			positionValue:
				price != null && paid === PRICE_CURRENCY
					? money(holding.shares * price, PRICE_CURRENCY, locale)
					: 'Pending'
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
