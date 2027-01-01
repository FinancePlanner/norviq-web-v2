// Must run before any Date use: the staleness boundary is a UTC-civil rule, and
// a runtime in a UTC+13 zone is the case a local-calendar version gets wrong.
process.env.TZ = 'Pacific/Auckland';

import { describe, expect, it } from 'vitest';
import { civilDateLabel, isStale, readableDates } from './as-of.js';

describe('as-of', () => {
	it('runs under a non-UTC zone', () => {
		expect(new Date('2026-11-24T21:00:00Z').getTimezoneOffset()).not.toBe(0);
	});

	it('compares civil dates in UTC, not the local calendar', () => {
		// UTC 24 Nov, Auckland 25 Nov.
		const now = new Date('2026-11-24T21:00:00Z');
		expect(isStale('2026-11-20', now)).toBe(false);
		expect(isStale('2026-11-19', now)).toBe(true);
	});

	it('treats an unparseable date as stale', () => {
		expect(isStale('nope', new Date('2026-11-24T21:00:00Z'))).toBe(true);
	});

	it('labels a civil date in the locale', () => {
		expect(civilDateLabel('2026-11-21', 'pt-PT').toLowerCase()).toContain('nov');
	});
});

describe('readableDates', () => {
	it.each([
		['2026-09-30', '30 Sep 2026'],
		['2026-09-30T23:30:00Z', '30 Sep 2026, 23:30 UTC'],
		['2026-09-30T00:30:00.125+02:00', '30 Sep 2026, 00:30 +02:00'],
		['2026-09-30T14:05', '30 Sep 2026, 14:05'],
		['Next meeting 2027-01-26 – 2027-01-27', 'Next meeting 26 Jan 2027 – 27 Jan 2027'],
		['last week', 'last week'],
		['2026-09-30T14:05+0200', '30 Sep 2026, 14:05 +0200'],
		['2026-09-30T14:05:00+02', '30 Sep 2026, 14:05 +02'],
		['Filed 2026-09-30.', 'Filed 30 Sep 2026.'],
		['2026-01-02 2026-01-03', '2 Jan 2026 3 Jan 2026'],
		['2026-01-02,2026-01-03', '2 Jan 2026,3 Jan 2026'],
		['', '']
	])('reads %s', (raw, shown) => {
		expect(readableDates(raw, 'en')).toBe(shown);
	});
});

it.each([
	'2026-13-45',
	'2026-00-10',
	'2026-02-30',
	'0001-01-01T00:00:00Z',
	'12026-09-30',
	'2026-09-301',
	'q2026-09-30',
	'2026-09-30b',
	'INV-2026-09-30',
	'2026-09-30-2',
	'/daily/2026-09-30',
	'2026-09-30/am',
	'run_2026-09-30',
	'2026-09-30_v2'
])('readableDates leaves %s as it is', (raw) => {
	expect(readableDates(raw, 'en')).toBe(raw);
});

it('readableDates writes a date in Portuguese', () => {
	expect(readableDates('2026-09-30', 'pt-PT')).toMatch(/^30 set\.? 2026$/);
});
