import { describe, expect, it } from 'vitest';
import { translator } from '#lib/i18n/index.js';
import type { DetailViewModel } from './detail.js';
import { emptyDetailViewModel } from './detail.server.js';
import { keyFigures } from './key-figures.js';

const vm = (over: Partial<DetailViewModel> = {}): DetailViewModel => ({
	...emptyDetailViewModel('NVDA', ''),
	marketCap: '$3.36T',
	return3M: '−41.52%',
	return3MClass: 'negative',
	return6M: '+2.00%',
	return6MClass: 'positive',
	returnYTD: '0.00%',
	returnYTDClass: 'neutral',
	return1Y: '—',
	return1YClass: '',
	...over
});

const ratios = {
	hasData: true,
	error: '',
	metrics: [
		{ label: 'P/E ratio', value: '28.50' },
		{ label: 'Net margin', value: '55.0%' },
		{ label: 'Beta', value: '1.70' },
		{ label: '52W high', value: '$212.19' }
	]
};

const en = translator('en');
const pt = translator('pt-PT');

describe('keyFigures', () => {
	it('gives a free account the market cap, four returns and one locked row', () => {
		// Ratios in the view model must not reach the page either.
		expect(keyFigures(vm({ basicFinancials: ratios }), false, 'en', en)).toEqual([
			{ label: 'Market cap', value: '$3.36T' },
			{ label: '3 months', value: '−41.52%', tone: 'down' },
			{ label: '6 months', value: '+2.00%', tone: 'up' },
			{ label: 'This year', value: '0.00%', tone: 'flat' },
			{ label: '1 year', value: '—' },
			{ label: 'P/E and margin', value: '', locked: true }
		]);
	});

	it('gives Pro the ratios in place of the locked row', () => {
		const rows = keyFigures(vm({ basicFinancials: ratios }), true, 'en', en);
		expect(rows.slice(5)).toEqual(ratios.metrics);
		expect(rows.some((row) => row.locked)).toBe(false);
	});

	it('prints a dash for every figure that did not load', () => {
		const rows = keyFigures(emptyDetailViewModel('NVDA', ''), true, 'en', en);
		expect(rows.map((row) => row.label)).toEqual([
			'Market cap',
			'3 months',
			'6 months',
			'This year',
			'1 year',
			'P/E ratio',
			'Net margin'
		]);
		for (const row of rows) expect(row).toEqual({ label: row.label, value: '—' });
	});

	it('names the rows in Portuguese', () => {
		const labels = (isPro: boolean) =>
			keyFigures(vm({ basicFinancials: ratios }), isPro, 'pt-PT', pt).map((row) => row.label);
		expect(labels(false)).toEqual([
			'Capitalização',
			'3 meses',
			'6 meses',
			'Este ano',
			'1 ano',
			'P/E e margem'
		]);
		expect(labels(true).slice(5)).toEqual([
			'Rácio P/E',
			'Margem líquida',
			'Beta',
			'Máximo de 52 semanas'
		]);
	});
});
