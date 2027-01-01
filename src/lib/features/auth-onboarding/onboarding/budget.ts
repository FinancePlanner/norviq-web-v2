// The first budget: what is typed, and how it is split. The page and the server read it alike.

export const BUDGET_STEPS = ['pay', 'split'] as const;
export type BudgetStep = (typeof BUDGET_STEPS)[number];

/** As the API stores them. */
export const PILLARS = ['fundamentals', 'futureYou', 'fun'] as const;
export type Pillar = (typeof PILLARS)[number];

const MAX_PAY = 1_000_000_000_000;

const PLAIN = /^(\d+)(?:[.,](\d{0,2}))?$/;
const GROUPED = /^([1-9]\d{0,2}(?:([.,'’])\d{3})(?:\2\d{3})*)(?:(?!\2)[.,](\d{0,2}))?$/;

/**
 * "2600", "2,600", "2.600,50", or null. One separator before three digits groups them in both
 * languages: nobody is paid in thousandths.
 */
export function readPay(typed: string): number | null {
	const text = typed.replace(/[\s\p{Sc}]/gu, '');
	const grouped = GROUPED.exec(text);
	const [whole, cents] = grouped ? [grouped[1], grouped[3]] : (PLAIN.exec(text)?.slice(1) ?? []);
	if (!whole) return null;
	const pay = Number(`${whole.replace(/\D/g, '')}.${cents || 0}`);
	return pay > 0 && pay <= MAX_PAY ? pay : null;
}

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
