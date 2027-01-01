// The first budget: what is typed, and how it is split. The page and the server read it alike.

import { currencyDigits, currencySigns } from '#lib/money.js';

const BUDGET_STEPS = ['pay', 'split'] as const;
export type BudgetStep = (typeof BUDGET_STEPS)[number];

/** As the API stores them. */
export const PILLARS = ['fundamentals', 'futureYou', 'fun'] as const;
export type Pillar = (typeof PILLARS)[number];

const MAX_PAY = 1_000_000_000_000;

const PLAIN = /^(\d+)(?:[.,](\d{0,2}))?$/;
const GROUPED = /^([1-9]\d{0,2}(?:([.,'’])\d{3})(?:\2\d{3})*)(?:(?!\2)[.,](\d{0,2}))?$/;
/** "12,34,567.50" */
const INDIAN = /^([1-9]\d?(?:,\d{2})+,\d{3})(?:\.(\d{0,2}))?$/;

/** The sign or code of the currency itself may stand before or after the amount, no other. */
function withoutSign(typed: string, currency: string): string {
	let text = typed.replace(/\s/g, '').toUpperCase();
	const signs = currencySigns(currency).map((sign) => sign.replace(/\s/g, '').toUpperCase());
	// "US$" before "$".
	signs.sort((a, b) => b.length - a.length);
	const first = signs.find((sign) => text.startsWith(sign));
	if (first) text = text.slice(first.length);
	const last = signs.find((sign) => text.endsWith(sign));
	return last ? text.slice(0, -last.length) : text;
}

/**
 * "2600", "2,600", "2.600,50", or null. One separator before three digits groups them in both
 * languages: nobody is paid in thousandths.
 */
export function readAmount(typed: string, currency: string): number | null {
	const text = withoutSign(typed, currency);
	const grouped = GROUPED.exec(text);
	const [whole, cents] = grouped
		? [grouped[1], grouped[3]]
		: ((PLAIN.exec(text) ?? INDIAN.exec(text))?.slice(1) ?? []);
	if (!whole || (cents !== undefined && currencyDigits(currency) === 0)) return null;
	const amount = Number(`${whole.replace(/\D/g, '')}.${cents || 0}`);
	return amount <= MAX_PAY ? amount : null;
}

export const readPay = (typed: string, currency: string): number | null =>
	readAmount(typed, currency) || null;

/** "50", "33,3" or "20 %". Empty is 0, and null is not a percentage. */
export function readShare(typed: string): number | null {
	const text = typed.replace(/[\s%]/g, '').replace(',', '.');
	if (text === '') return 0;
	return /^(\d{1,6}\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

export interface Split {
	kind: 'left' | 'over' | 'done' | 'unreadable';
	/** What is left, or too much. */
	percent: number;
}

const hundredths = (value: number) => Math.round(value * 100) / 100;

/** Three times 33.3 counts as all of it. */
export function splitOf(shares: (number | null)[]): Split {
	let total = 0;
	for (const share of shares) {
		if (share === null) return { kind: 'unreadable', percent: 0 };
		total += share;
	}
	total = hundredths(total);
	if (total < 99.9) return { kind: 'left', percent: hundredths(100 - total) };
	if (total > 100.1) return { kind: 'over', percent: hundredths(total - 100) };
	return { kind: 'done', percent: 0 };
}

/**
 * What each percentage of the pay comes to, as it is shown. When they are exactly 100%, the amounts
 * add up to the pay: what rounding left over is in the largest part.
 */
export function amountsOf(
	pay: number,
	shares: (number | null)[],
	currency: string
): (number | null)[] {
	const unit = 10 ** currencyDigits(currency);
	const rounded = (value: number) => Math.round(value * unit) / unit;
	const amounts = shares.map((share) => (share === null ? null : rounded((pay * share) / 100)));
	const total = shares.reduce<number>((sum, share) => sum + (share ?? NaN), 0);
	// 33.3 + 33.3 + 33.4 is not quite 100 to a computer.
	if (!(Math.abs(total - 100) < 1e-9)) return amounts;
	const all = amounts as number[];
	const largest = all.indexOf(Math.max(...all));
	const others = all.reduce((sum, amount, i) => (i === largest ? sum : sum + amount), 0);
	return all.map((amount, i) => (i === largest ? rounded(pay - others) : amount));
}
