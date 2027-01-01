import { describe, expect, it } from 'vitest';
import { readableDates } from './readable-dates.js';

describe('readableDates', () => {
	it.each([
		['2026-09-30', '30 Sep 2026'],
		['2026-09-30T23:30:00Z', '30 Sep 2026, 23:30 UTC'],
		['2026-09-30T00:30:00.125+02:00', '30 Sep 2026, 00:30 +02:00'],
		['2026-09-30T14:05', '30 Sep 2026, 14:05'],
		['Next meeting 2027-01-26 – 2027-01-27', 'Next meeting 26 Jan 2027 – 27 Jan 2027'],
		['last week', 'last week'],
		['', '']
	])('reads %s', (raw, shown) => {
		expect(readableDates(raw, 'en')).toBe(shown);
	});
});
