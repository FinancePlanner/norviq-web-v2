import { describe, expect, it } from 'vitest';
import { buildAnalysisTabVM } from './mappers.js';

type Args = Parameters<typeof buildAnalysisTabVM>;

// The API sends fractions, also past 1: 1.5 is a growth of 150%.
describe('the growth and the margins of the analysis', () => {
	const tab = buildAnalysisTabVM(
		{
			symbol: 'FAST',
			ttmEPSGrowth: 1.5,
			ttmRevenueGrowth: 0.085,
			grossMargin: 0.462,
			netMargin: -3.5
		} as unknown as Args[0],
		null,
		[
			{ date: '2025-12-31', revenueGrowth: 0.5, epsgrowth: -1.25 },
			{ date: '2026-12-31', revenueGrowth: 2, epsgrowth: 1 }
		] as unknown as Args[2],
		null,
		{
			currencies: { price: 'USD', reports: 'USD', mixed: false },
			locale: 'en',
			basics: [],
			consensus: { hasData: false }
		} as unknown as Args[4]
	);
	const metrics = [...tab.kpis, ...tab.sections.flatMap((s) => s.metrics)];
	const values = (label: string) => [
		...new Set(metrics.filter((m) => m.label === label).map((m) => m.value))
	];
	const lines = tab.sections.flatMap((s) => s.growthSparklines);

	it('are written at their full size', () => {
		expect(values('TTM EPS growth')).toEqual(['+150.00%']);
		expect(values('TTM revenue growth')).toEqual(['+8.50%']);
		expect(values('Gross margin')).toEqual(['46.2%']);
		expect(values('Net margin')).toEqual(['-350.0%']);
	});

	it('are drawn at their full size over the years', () => {
		expect(lines.map((l) => [l.label, l.latest])).toEqual([
			['Revenue growth', '+200.00%'],
			['EPS growth', '+100.00%']
		]);
		expect(lines.map((l) => l.points.map((p) => p.value))).toEqual([
			[50, 200],
			[-125, 100]
		]);
	});
});
