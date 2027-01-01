import { describe, expect, it } from 'vitest';
import { amount, day, moment } from './amount.js';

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

describe('moment', () => {
	const late = '2026-10-29T23:30:00.000Z';
	const early = '2026-10-29T00:30:00Z';

	it.each([
		[late, 'America/New_York', '29 Oct 2026, 7:30\u00a0PM'],
		[late, 'Europe/Athens', '30 Oct 2026, 1:30\u00a0AM'],
		[early, 'America/New_York', '28 Oct 2026, 8:30\u00a0PM'],
		[early, 'Europe/Athens', '29 Oct 2026, 2:30\u00a0AM']
	])('reads %s on the clock of %s', (raw, zone, written) => {
		expect(moment(raw, 'en', zone)).toBe(written);
	});

	it('writes the clock the Portuguese way', () => {
		expect(moment(late, 'pt-PT', 'Europe/Lisbon')).toBe(`${day(late, 'pt-PT')}, 23:30`);
	});

	it('names UTC, which is also what an unknown zone falls back to', () => {
		expect(moment(late, 'en', 'UTC')).toBe('29 Oct 2026, 11:30\u00a0PM UTC');
	});

	it.each(['America/New_York', 'Pacific/Kiritimati'])(
		'leaves a value without a time on its day in %s',
		(zone) => {
			expect(moment('2026-10-29', 'en', zone)).toBe('29 Oct 2026');
		}
	);

	it.each([undefined, ''])('is a dash for %s', (raw) => {
		expect(moment(raw, 'en', 'UTC')).toBe('\u2014');
	});
});
