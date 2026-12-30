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
			cadence: 'Quarterly'
		});
	});

	it('says "As of" for any other cadence', () => {
		expect(en({ asOf: '2026-12-28', cadence: 'daily' })).toEqual({
			source: 'SEC filings (13F)',
			date: 'As of 28 Dec 2026',
			cadence: 'Daily'
		});
	});

	it.each([
		['intraday', 'Intraday', 'Durante o dia'],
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
			cadence: null
		});
	});

	it('writes the date in Portuguese', () => {
		const parts = sourceParts(meta, translator('pt-PT'), 'pt-PT');
		expect(parts.date).toMatch(/^Trimestre até 30 .*2026$/);
		expect(parts.cadence).toBe('Trimestral');
	});
});
