import { expect, it } from 'vitest';
import { mapSectorGains } from './subpages.server.js';

const payload = {
	baseCurrency: 'EUR',
	totalMarketValue: 9000,
	totalCostBasis: 10_000,
	totalUnrealizedPnl: -1000,
	sectors: [
		{
			sector: 'Energy',
			marketValue: 9000,
			costBasis: 10_000,
			unrealizedPnl: -1000,
			unrealizedPnlPercent: -10,
			weightPercent: 100
		}
	]
};

it('prints every amount in the currency the API reports', () => {
	const vm = mapSectorGains(payload, 'en');
	expect([vm.totalUnrealizedPnl, vm.totalMarketValue]).toEqual(['\u2212€1,000.00', '€9,000.00']);
	expect(vm.rows[0]).toMatchObject({
		marketValue: '€9,000.00',
		costBasis: '€10,000.00',
		unrealizedPnl: '\u2212€1,000.00',
		unrealizedPnlPercent: '\u221210.00%',
		weightPercent: '100.0%',
		positive: false
	});
});

it.each([
	[-1000, -1],
	[0, 0],
	[250, 1]
])('gives a total of %d the sign %d', (totalUnrealizedPnl, sign) => {
	expect(mapSectorGains({ ...payload, totalUnrealizedPnl }, 'en').totalSign).toBe(sign);
});
