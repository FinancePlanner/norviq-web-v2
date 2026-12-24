import { describe, expect, it } from 'vitest';
import { importedStatsFromPortfolioSummary, mapSummaryAllocations } from './allocation.server.js';

const fmt = { currency: 'EUR', locale: 'en' } as const;

// A EUR portfolio worth 1,000: 500 EUR of ASML, 440 EUR of Toyota (80,000 JPY)
// and 60 EUR cash. BRL has no exchange rate, so the total leaves VALE3 out.
const allocation = [
	{ symbol: 'ASML', value: 500, currency: 'EUR', valueInBase: 500, baseCurrency: 'EUR' },
	{ symbol: '7203', value: 80_000, currency: 'JPY', valueInBase: 440, baseCurrency: 'EUR' },
	{ symbol: 'CASH', value: 60, currency: 'EUR', valueInBase: 60, baseCurrency: 'EUR' },
	{ symbol: 'VALE3', value: 900, currency: 'BRL', valueInBase: null, baseCurrency: 'EUR' }
];

describe('allocation in several currencies', () => {
	it('weighs and prints each holding in the base currency', () => {
		const [rows, chart] = mapSummaryAllocations(allocation, 1000, 'c', fmt);
		expect(rows.slice(0, 3).map((r) => [r.label, r.value, r.percent])).toEqual([
			['ASML', '€500.00', '50.0%'],
			['7203', '€440.00', '44.0%'],
			['CASH', '€60.00', '6.0%']
		]);
		expect(chart?.weights).toEqual([50, 44, 6]);
	});

	it('gives a holding without an exchange rate its own amount and no weight', () => {
		const [rows, chart] = mapSummaryAllocations(allocation, 1000, 'c', fmt);
		expect(rows[3]).toMatchObject({ label: 'VALE3', value: 'R$900.00', percent: '—' });
		expect(chart?.labels).toEqual(['ASML', '7203', 'CASH']);
	});

	it('uses the same weights for the concentration checks', () => {
		const stats = importedStatsFromPortfolioSummary({
			baseCurrency: 'EUR',
			totalValue: 1000,
			totalCost: 900,
			unrealizedPnl: 100,
			realizedPnl: 0,
			cashBalance: 60,
			allocation
		});
		expect(stats.totalPositions).toBe(4);
		expect(stats.stockAllocations.map((a) => [a.symbol, a.weightPercent])).toEqual([
			['ASML', 50],
			['7203', 44],
			['CASH', 6]
		]);
	});
});
