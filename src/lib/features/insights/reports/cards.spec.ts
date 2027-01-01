import { describe, expect, it } from 'vitest';
import type { components } from '#lib/api/schema.js';
import { translator } from '#lib/i18n/index.js';
import {
	mapCashFlow,
	mapNetWorth,
	mapPerformance,
	mapQuickStats,
	mapSavingsRate,
	mapSpending,
	type ReportsFmt
} from './load.server.js';

type S = components['schemas'];
const NBSP = ' ';

function month(monthStart: string, actual: number): S['BudgetMonthSummaryResponse'] {
	return {
		monthStart,
		planned: 2000,
		actual,
		salary: 3000,
		myPlanned: 2000,
		partnerPlanned: 0,
		myActual: actual,
		partnerActual: 0,
		pillarActuals: {},
		pillarPlans: {},
		myPillarActuals: {},
		partnerPillarActuals: {},
		myPillarPlans: {},
		partnerPillarPlans: {}
	};
}

const overview: S['ReportsOverviewResponse'] = {
	generatedAt: '2026-11-24T12:00:00Z',
	portfolioStatistics: {
		totalPositions: 3,
		totalMarketValue: 48432.05,
		totalCostBasis: 40000,
		totalUnrealizedPnl: 8432.05,
		totalRealizedPnl: -120,
		stockSummaries: [],
		stockAllocations: [],
		sectorAllocations: [],
		calendarPerformance: []
	},
	monthlySummaries: [month('2026-10-01', 1500), month('2026-11-01', 1234.5)],
	yearlySummaries: [],
	latestMonthSummary: month('2026-11-01', 1234.5),
	latestPillarSummaries: [],
	cashFlow: [
		{ monthStart: '2026-10-01', income: 3000, expenses: 1500, net: 1500, savingsRate: 50 },
		{ monthStart: '2026-11-01', income: 3000, expenses: 1234.5, net: 1765.5, savingsRate: 58.85 }
	]
};

const fmt: ReportsFmt = {
	currency: 'USD',
	spendCurrency: 'EUR',
	locale: 'pt-PT',
	t: translator('pt-PT')
};

describe('Reports cards (DS 2.0: one screen, one format)', () => {
	it('prints spend in the budget currency and the locale', () => {
		const card = mapSpending(overview, fmt);
		expect(card.latestMonth).toBe(`1234,50${NBSP}€`);
		expect(card.changeLabel).toBe('−17,7% vs mês anterior');
	});

	it('prints cash flow in the budget currency', () => {
		const card = mapCashFlow(overview, fmt);
		expect(card.latestIncome).toBe(`3000,00${NBSP}€`);
		expect(card.latestNet).toBe(`+1765,50${NBSP}€`);
	});

	it('prints portfolio figures in the account currency', () => {
		const stats = mapQuickStats(overview, null, fmt).stats;
		expect(stats.find((s) => s.label === 'Market value')?.value).toBe(`48${NBSP}432,05${NBSP}US$`);
		expect(stats.find((s) => s.label === 'Realized P/L')?.value).toBe(`−120,00${NBSP}US$`);
	});
});

describe('a month that is partly the partner’s', () => {
	const en: ReportsFmt = { ...fmt, locale: 'en', t: translator('en') };
	const shared = (monthStart: string, actual: number, myActual: number) => ({
		...month(monthStart, actual),
		myActual,
		partnerActual: actual - myActual
	});
	const of = (...monthlySummaries: S['BudgetMonthSummaryResponse'][]) => ({
		...overview,
		monthlySummaries,
		latestMonthSummary: monthlySummaries.at(-1)!
	});
	const ours = of(shared('2026-10-01', 1500, 900), shared('2026-11-01', 1234.5, 600));

	it('counts the person’s share in the cash flow, like the spending beside it', () => {
		const card = mapCashFlow(ours, en);
		expect(card.latestExpenses).toBe(mapSpending(ours, en).latestMonth);
		expect(card).toMatchObject({
			latestIncome: '€3,000.00',
			latestExpenses: '€600.00',
			latestNet: '+€2,400.00',
			changeLabel: '+14.3% vs last month'
		});
		expect(card.chart?.values).toEqual([2100, 2400]);
	});

	it('and in the savings rate', () => {
		const card = mapSavingsRate(ours, en);
		expect(card.latestRate).toBe('80.0%');
		expect(card.chart?.values).toEqual([70, 80]);
	});

	it('leaves a month without its row as it came', () => {
		const one = of(shared('2026-11-01', 1234.5, 600));
		expect(mapCashFlow(one, en).chart?.values).toEqual([1500, 2400]);
		expect(mapSavingsRate(one, en).chart?.values).toEqual([50, 80]);
	});

	it('leaves all in full when one of them does not know the share', () => {
		const old = { ...month('2026-10-01', 1500), myActual: undefined as unknown as number };
		const mixed = of(old, shared('2026-11-01', 1234.5, 600));
		expect(mapCashFlow(mixed, en).chart?.values).toEqual([1500, 1765.5]);
	});

	it('has a rate of nothing without a salary', () => {
		const none = of({ ...shared('2026-11-01', 1234.5, 600), salary: 0 });
		expect(mapSavingsRate(none, en).chart?.values).toEqual([50, 0]);
		expect(mapCashFlow(none, en).latestNet).toBe('−€600.00');
	});
});

describe('Reports change (measured on the series, never "vs previous close")', () => {
	const now = new Date('2026-11-24T12:00:00Z');
	const en: ReportsFmt = { ...fmt, locale: 'en', t: translator('en') };
	const perf = (points: { date: string; value: number }[]): S['PortfolioPerformanceResponse'] => ({
		baseCurrency: 'USD',
		range: '1M',
		points,
		changes: {
			day: {
				percent: 0.134,
				absolute: 1,
				fromDate: '2026-11-10',
				toDate: '2026-11-11',
				basis: 'previousTradingDay'
			}
		}
	});
	const fresh = [
		{ date: '2026-10-25', value: 40000 },
		{ date: '2026-11-10', value: 44000 },
		{ date: '2026-11-23', value: 46874.85 }
	];
	const stale = [
		{ date: '2026-11-05', value: 810.19 },
		{ date: '2026-11-08', value: 870.5 },
		{ date: '2026-11-11', value: 919.06 }
	];

	it('labels a fresh change with its range', () => {
		const nw = mapNetWorth(overview, perf(fresh), en, now);
		expect(nw.changeLabel).toBe('+17.2% 1 month');
		expect(nw.changePositive).toBe(true);
		expect(nw.chartSummary).toBe('Portfolio up 17.2% over 1 month');
		expect(mapPerformance(perf(fresh), en, now).changeLabel).toBe('+17.2% 1 month');
	});

	it('hides a stale change and dates the prices instead', () => {
		const nw = mapNetWorth(overview, perf(stale), en, now);
		expect(nw.changeLabel).toBe('');
		expect(nw.asOfCaption).toBe('Prices as of 11 Nov 2026');
		const p = mapPerformance(perf(stale), en, now);
		expect(p.changeLabel).toBe('');
		expect(p.asOfCaption).toBe('Prices as of 11 Nov 2026');
	});
});
