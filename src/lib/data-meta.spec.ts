import { describe, expect, it } from 'vitest';
import { translator } from '#lib/i18n/index.js';
import { sourceParts, type DataMeta } from './data-meta';

const meta: DataMeta = {
	source: 'SEC filings (13F)',
	asOf: '2026-09-30',
	updatedAt: '2026-12-30T01:00:00Z',
	cadence: 'quarterly',
	stale: false
};
const en = (over: Partial<DataMeta> = {}) =>
	sourceParts({ ...meta, ...over }, translator('en'), 'en');

describe('sourceParts', () => {
	it('names the quarter end for quarterly data', () => {
		expect(en()).toEqual({
			source: 'SEC filings (13F)',
			date: 'Quarter to 30 Sep 2026',
			staleNote: null,
			cadence: 'Quarterly'
		});
	});

	it('says "As of" for any other cadence', () => {
		expect(en({ asOf: '2026-12-28', cadence: 'daily' })).toEqual({
			source: 'SEC filings (13F)',
			date: 'As of 28 Dec 2026',
			staleNote: null,
			cadence: 'Daily'
		});
	});

	it.each([
		['intraday', 'May be delayed', 'Pode ter atraso'],
		['daily', 'Daily', 'Diário'],
		['twice-monthly', 'Twice a month', 'Duas vezes por mês'],
		['monthly', 'Monthly', 'Mensal'],
		['quarterly', 'Quarterly', 'Trimestral'],
		['static', 'Fixed', 'Fixo']
	])('labels the %s cadence in both languages', (cadence, english, portuguese) => {
		expect(en({ cadence }).cadence).toBe(english);
		expect(sourceParts({ ...meta, cadence }, translator('pt-PT'), 'pt-PT').cadence).toBe(
			portuguese
		);
	});

	it.each(['weekly', '', 'toString'])('leaves out the unknown cadence "%s"', (cadence) => {
		expect(en({ cadence })).toEqual({
			source: 'SEC filings (13F)',
			date: 'As of 30 Sep 2026',
			staleNote: null,
			cadence: null
		});
	});

	it('writes the date in Portuguese', () => {
		const parts = sourceParts(meta, translator('pt-PT'), 'pt-PT');
		expect(parts.date).toMatch(/^Trimestre até 30 .*2026$/);
		expect(parts.cadence).toBe('Trimestral');
	});

	it('says in words that stale data is out of date', () => {
		expect(en({ stale: true }).staleNote).toBe('Out of date');
		expect(sourceParts({ ...meta, stale: true }, translator('pt-PT'), 'pt-PT').staleNote).toBe(
			'Desatualizado'
		);
	});

	it.each(['', undefined, null, 'soon', '2026-13-45', '2026-02-30'])(
		'has no date when asOf is %j',
		(asOf) => {
			// The API is not type-checked at run time, so a missing value can arrive.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			const over = { asOf: asOf as string };
			expect(en(over).date).toBeNull();
			expect(en({ ...over, cadence: 'daily' }).date).toBeNull();
		}
	);

	it('reads an RFC 3339 asOf', () => {
		expect(en({ asOf: '2026-09-30T23:30:00Z' }).date).toBe('Quarter to 30 Sep 2026');
	});
});
