import { describe, expect, it } from 'vitest';
import { formatCurrency } from '#lib/format.js';
import { formatBudgetCurrency } from './planner.server.js';

describe('formatBudgetCurrency', () => {
	it('signed, prints a USD budget exactly as formatCurrency does', () => {
		for (const v of [
			0, -0, 0.004, 12.5, -12.5, 999.996, 1000, -1234.5, 999_999.99, 1_000_000, -2_345_678
		])
			expect(formatBudgetCurrency(v, 'USD', { signed: true })).toBe(formatCurrency(v));
	});

	it('signed, keeps the minus sign and the short form in other currencies', () => {
		const signed = (v: number, code: string) => formatBudgetCurrency(v, code, { signed: true });
		expect(signed(-150.5, 'EUR')).toBe('-€150.50');
		expect(signed(-1_234_567, 'gbp')).toBe('-£1.23M');
		expect(signed(1200, 'JPY')).toBe('¥1,200.00');
		expect(signed(-12, 'CHF')).toBe('-CHF 12.00');
	});

	it('unsigned, prints the size of a drift in full, as before', () => {
		expect(formatBudgetCurrency(-99.5, 'USD')).toBe('$99.50');
		expect(formatBudgetCurrency(1_234_567, 'EUR')).toBe('€1,234,567.00');
		expect(formatBudgetCurrency(5, 'CHF')).toBe('CHF 5.00');
	});
});
