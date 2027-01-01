import { describe, expect, it } from 'vitest';
import { amount, day } from './amount.js';

describe('amount', () => {
	it('is money in its own currency', () => {
		expect(amount(-10719.26, 'USD', 'en')).toBe('−$10,719.26');
	});

	it('puts a dash where the currency is unknown', () => {
		expect(amount(12.5, '', 'en')).toBe('12.50\u00a0—');
	});

	it.each([undefined, null, Number.NaN])('is a dash, not a number, for %s', (value) => {
		expect(amount(value, 'USD', 'en')).toBe('—');
	});
});

describe('day', () => {
	it.each(['2026-10-29', '2026-10-29T00:00:00.000Z'])('reads %s as the 29th', (raw) => {
		expect(day(raw, 'en')).toBe('29 Oct 2026');
	});

	it.each([undefined, ''])('is a dash for %s', (raw) => {
		expect(day(raw, 'en')).toBe('—');
	});
});
