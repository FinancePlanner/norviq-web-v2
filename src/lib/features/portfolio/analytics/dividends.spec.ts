import { describe, expect, it } from 'vitest';
import { emptyDividendsViewModel, mapDividends } from './subpages.server.js';

describe('mapDividends', () => {
	it('prints dividends in the account currency so totals match the chart tooltip', () => {
		const vm = mapDividends(
			{
				available: true,
				annualProjectedIncome: 1234,
				upcomingDividends: [
					{
						symbol: 'ASML',
						exDividendDate: '2026-12-01',
						paymentDate: '2026-12-15',
						amountPerShare: 1.75,
						projectedTotal: 17.5
					}
				],
				monthlyBreakdown: [{ month: '2026-12', amount: 17.5 }]
			},
			{ currency: 'EUR', locale: 'pt-PT' }
		);
		expect(vm.currency).toBe('EUR');
		expect(vm.annualProjectedIncome).toBe('1234,00 €');
		expect(vm.upcoming[0].amountPerShare).toBe('1,75 €');
		expect(vm.monthlyChart).toEqual({ labels: ['Dec'], values: [17.5] });
	});

	it.each([{ available: false }, {}])(
		'shows no figure when the server has no dividend source: %o',
		(marker) => {
			// {} is a server from before `available`: its figures were invented.
			const vm = mapDividends(
				{
					...marker,
					annualProjectedIncome: 82.5,
					upcomingDividends: [
						{
							symbol: 'XLE',
							exDividendDate: '2026-07-01',
							paymentDate: '2026-07-15',
							amountPerShare: 4,
							projectedTotal: 20
						}
					],
					monthlyBreakdown: [{ month: '2026-07', amount: 20.625 }]
				},
				{ currency: 'EUR', locale: 'en' }
			);
			expect(vm).toEqual(emptyDividendsViewModel());
			expect(vm.available).toBe(false);
		}
	);
});
