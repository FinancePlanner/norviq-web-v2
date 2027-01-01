import { describe, expect, it } from 'vitest';
import { mapBasicFinancials } from './detail.server.js';

describe('mapBasicFinancials', () => {
	it('writes both net margins as a percentage', () => {
		const { metrics } = mapBasicFinancials(
			{
				symbol: 'AAPL',
				metric: { netProfitMarginTTM: 27.6 },
				series: { annual: { netMargin: [{ period: '2026-09-26', v: 0.2761 }] } }
			} as unknown as Parameters<typeof mapBasicFinancials>[0],
			'USD'
		);
		expect(metrics).toEqual([
			{ label: 'Net margin', value: '27.6%' },
			{ label: 'Net margin (annual)', value: '27.6%' }
		]);
	});

	it('keeps a loss larger than the revenue at its full size', () => {
		const { metrics } = mapBasicFinancials(
			{
				symbol: 'LOSS',
				metric: { netProfitMarginTTM: -350 },
				series: { annual: { netMargin: [{ period: '2026-09-26', v: -3.5 }] } }
			} as unknown as Parameters<typeof mapBasicFinancials>[0],
			'USD'
		);
		expect(metrics.map((row) => row.value)).toEqual(['-350.0%', '-350.0%']);
	});
});
