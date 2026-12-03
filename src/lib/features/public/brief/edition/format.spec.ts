import { describe, expect, it } from 'vitest';
import {
	directionOf,
	formatBps,
	formatLevel,
	formatLongDate,
	formatPercent,
	formatShortDate,
	formatSigned,
	formatTime,
	formatYield,
	isCalendarDate,
	parseLegacyPercent,
	zonedDate,
	zonedInstant
} from './format.js';
import { editionStrings } from './strings.js';

const MINUS = '−';

describe('edition formatting', () => {
	it('formats levels in the brief convention for each language', () => {
		expect(formatLevel(25029.33, 'en')).toBe('25,029.33');
		expect(formatLevel(25029.33, 'pt-PT')).toBe('25.029,33');
		expect(formatLevel(7698, 'pt-PT')).toBe('7.698,00');
	});

	it('signs moves with a true minus and a plus', () => {
		expect(formatSigned(-1490.32, 'en', 2)).toBe(MINUS + '1,490.32');
		expect(formatSigned(12.6, 'en', 2)).toBe('+12.60');
		expect(formatPercent(-5.61, 'en')).toBe(MINUS + '5.61%');
		expect(formatPercent(-5.61, 'pt-PT')).toBe(MINUS + '5,61%');
		expect(formatPercent(0.48, 'en')).toBe('+0.48%');
	});

	it('never shows a sign on a move that rounds to zero', () => {
		expect(formatPercent(-0.001, 'en')).toBe('0.00%');
		expect(directionOf(-0.001)).toBe('flat');
		expect(directionOf(-0.006)).toBe('down');
	});

	it('quotes yields as a level and moves in basis points', () => {
		expect(formatYield(4.91, 'en', 3)).toBe('4.910%');
		expect(formatBps(-13.9, 'en')).toBe(MINUS + '13.9 bp');
		expect(formatBps(-13.9, 'pt-PT')).toBe(MINUS + '13,9 p.b.');
	});

	it('formats dates and times in their zones', () => {
		expect(formatLongDate('2026-11-20', 'en')).toBe('20 November 2026');
		expect(formatLongDate('2026-11-20', 'pt-PT')).toBe('20 de novembro de 2026');
		expect(formatTime('2026-11-20T22:33:52Z', 'Europe/Lisbon', 'en')).toBe('22:33');
		expect(formatTime('2026-11-20T21:00:00Z', 'America/New_York', 'en')).toBe('16:00');
		expect(formatTime('not a date', 'Europe/Lisbon', 'en')).toBe('');
	});

	it('reads legacy unsigned percents in either language', () => {
		expect(parseLegacyPercent('5.61%')).toBe(5.61);
		expect(parseLegacyPercent('5,61%')).toBe(5.61);
		expect(parseLegacyPercent('1,234.50%')).toBe(1234.5);
		expect(parseLegacyPercent('1.234,50%')).toBe(1234.5);
		expect(parseLegacyPercent('n/a')).toBeNull();
	});

	it('formats a short date with its weekday from its own tables, or returns a bad date as given', () => {
		const en = editionStrings('en');
		const pt = editionStrings('pt-PT');
		expect(formatShortDate('2026-11-23', en)).toBe('Mon 23 Nov');
		expect(formatShortDate('2026-11-23', pt)).toBe('seg., 23 nov.');
		expect(formatShortDate('2026-11-29', en)).toBe('Sun 29 Nov');
		expect(formatShortDate('2026-11-29', pt)).toBe('dom., 29 nov.');
		expect(formatShortDate('2027-01-01', en)).toBe('Fri 1 Jan');
		expect(formatShortDate('2027-01-01', pt)).toBe('sex., 1 jan.');
		expect(formatShortDate('2026-08-15', pt)).toBe('sáb., 15 ago.');
		for (const bad of ['soon', '2026-13-01', '2026-02-30', '2026-11-00'])
			expect(formatShortDate(bad, en)).toBe(bad);
	});

	it('finds the instant of a wall time in its zone', () => {
		expect(zonedInstant('2026-11-23', '14:15', 'Europe/Berlin').toISOString()).toBe(
			'2026-11-23T13:15:00.000Z'
		);
		expect(zonedInstant('2026-07-01', '08:30', 'America/New_York').toISOString()).toBe(
			'2026-07-01T12:30:00.000Z'
		);
		expect(zonedInstant('2026-11-24', '09:30', 'Asia/Shanghai').toISOString()).toBe(
			'2026-11-24T01:30:00.000Z'
		);
	});

	it('names the calendar day of an instant on a zone wall clock', () => {
		const at = zonedInstant('2026-11-27', '08:30', 'Asia/Tokyo');
		expect(zonedDate(at, 'Europe/Lisbon')).toBe('2026-11-26');
		expect(zonedDate(at, 'Asia/Tokyo')).toBe('2026-11-27');
	});

	it('resolves a wall time inside the DST gap to a valid instant', () => {
		const at = zonedInstant('2026-03-29', '02:30', 'Europe/Berlin');
		expect(Number.isNaN(at.getTime())).toBe(false);
		expect(() => formatTime(at.toISOString(), 'Europe/Lisbon', 'en')).not.toThrow();
		expect(formatTime(at.toISOString(), 'Europe/Lisbon', 'en')).toMatch(/^\d\d:\d\d$/);
	});

	it('is an invalid Date for a malformed time, date or zone', () => {
		for (const [d, tm, tz] of [
			['2026-11-23', '25:00', 'Europe/Berlin'],
			['2026-11-23', 'noon', 'Europe/Berlin'],
			['23/11/2026', '14:15', 'Europe/Berlin'],
			['2026-11-23', '14:15', 'Mars/Base'],
			['2026-02-31', '14:15', 'Europe/Berlin']
		])
			expect(Number.isNaN(zonedInstant(d, tm, tz).getTime())).toBe(true);
	});

	it('pins a New York wall time after the spring change', () => {
		expect(zonedInstant('2026-03-10', '08:30', 'America/New_York').toISOString()).toBe(
			'2026-03-10T12:30:00.000Z'
		);
	});

	it('accepts only real calendar dates', () => {
		expect(isCalendarDate('2026-11-23')).toBe(true);
		expect(isCalendarDate('2028-02-29')).toBe(true);
		for (const bad of ['2026-13-45', '2026-02-31', '2026-02-29', '2026-00-10', '2026-1-5', ''])
			expect(isCalendarDate(bad), bad).toBe(false);
	});
});
