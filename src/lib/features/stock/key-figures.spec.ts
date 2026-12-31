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
		{ label: '52W high', value: '$212.19' },
		{ label: '52W low', value: '$86.62' },
		{ label: 'Sales/share', value: '7.10' }
	],
	yearRange: { low: 86.62, high: 212.19, currency: 'USD' }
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
		// The header shows the 52-week range.
		expect(rows.slice(1, 3)).toEqual([
			{ label: 'P/E ratio', value: '28.50' },
			{ label: 'Net margin', value: '55.0%' }
		]);
		expect(rows.slice(3, 7).map((row) => row.label)).toEqual([
			'3 months',
			'6 months',
			'This year',
			'1 year'
		]);
		expect(rows.slice(7)).toEqual([
			{ label: 'Beta', value: '1.70' },
			{ label: 'Sales/share', value: '7.10' }
		]);
		expect(rows.some((row) => row.locked)).toBe(false);
	});

	it('locks nothing while the plan is unknown, and shows the ratios the API gave', () => {
		const rows = (over: Partial<DetailViewModel>) =>
			keyFigures(vm({ billingUnknown: true, ...over }), false, 'en', en);
		expect(rows({ basicFinancials: ratios })).toEqual(
			keyFigures(vm({ basicFinancials: ratios }), true, 'en', en)
		);
		expect(rows({}).map((row) => row.label)).toEqual([
			'Market cap',
			'3 months',
			'6 months',
			'This year',
			'1 year'
		]);
	});

	it('prints a dash for every figure that did not load', () => {
		const rows = keyFigures(emptyDetailViewModel('NVDA', ''), true, 'en', en);
		expect(rows.map((row) => row.label)).toEqual([
			'Market cap',
			'P/E ratio',
			'Net margin',
			'3 months',
			'6 months',
			'This year',
			'1 year'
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
		expect(labels(true).slice(1, 3)).toEqual(['Rácio P/E', 'Margem líquida']);
		expect(labels(true).slice(7)).toEqual(['Beta', 'Vendas por ação']);
	});
});
