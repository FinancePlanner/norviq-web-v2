// Figures the stock page derives from raw API values. Pure.

import { compactMoney, type AppLocale } from '#lib/money.js';

/** Market cap as the profile sends it, in millions of the listing currency. */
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
