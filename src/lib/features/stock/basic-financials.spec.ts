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
});
