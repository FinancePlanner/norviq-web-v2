import { describe, expect, it } from 'vitest';
import { filingMoney, money } from './helpers.js';
import type { TaxMoney } from './types.js';

const of = (amount: unknown) => ({ amount, currency: 'USD' }) as TaxMoney;

// The exported files round ties to even, so the screen must too.
const cases: [string, unknown, string][] = [
	['a tie that is short in binary', 1.005, '$1.00'],
	['another short tie', 1.025, '$1.02'],
	['an exact tie', 2.125, '$2.12'],
	['an exact tie below an odd cent', 2.375, '$2.38'],
	['a negative tie', -2.125, '−$2.12'],
	['a negative that rounds to nothing', -0.001, '$0.00'],
	['zero', 0, '$0.00'],
	['an amount that arrives as text', '2.125', '$2.12'],
	['a large amount', 1234567890.125, '$1,234,567,890.12']
];

describe('tax amounts', () => {
	it.each(cases)('shows %s as the file does', (_, amount, shown) => {
		expect(money(of(amount), 'en')).toBe(shown);
		expect(filingMoney(amount as number, 'USD', 'en')).toBe(shown);
	});

	it.each([null, undefined, '', 'n/a'])('shows a dash for %s', (amount) => {
		expect(money(of(amount), 'en')).toBe('—');
		expect(filingMoney(amount as unknown as number, 'USD', 'en')).toBe('—');
	});

	it('shows a dash when there is no amount at all', () => {
		expect(money(null, 'en')).toBe('—');
	});
});

// The backend breaks a tie on the shortest decimal text, not on the binary value.
const halves: [number, string][] = [
	[1.005, '$1.00'],
	[1.015, '$1.02'],
	[1.025, '$1.02'],
	[2.125, '$2.12'],
	[2.675, '$2.68'],
	[0.005, '$0.00'],
	[9.995, '$10.00'],
	[0.0151, '$0.02'],
	[-1.015, '−$1.02'],
	[-0.005, '$0.00'],
	[1234567.015, '$1,234,567.02']
];

describe('half cents', () => {
	it.each(halves)('%s reads %s, as a number and as text', (amount, shown) => {
		expect(money(of(amount), 'en')).toBe(shown);
		expect(money(of(String(amount)), 'en')).toBe(shown);
	});

	it('reads the digits of a text, however many', () => {
		expect(money(of('1.00500000000000000001'), 'en')).toBe('$1.01');
		expect(money(of('2.50'), 'en')).toBe('$2.50');
		expect(money(of('1.5e3'), 'en')).toBe('$1,500.00');
	});
});
