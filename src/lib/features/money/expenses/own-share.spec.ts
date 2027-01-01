import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '#lib/api/schema.js';
import { translator } from '#lib/i18n/index.js';
import {
	loadOverviewViewModel,
	mapHealthMetrics
} from '#lib/features/dashboard/command-center/load.server.js';
import { buildOverviewFigures } from '#lib/features/dashboard/command-center/overview-vm.js';
import { loadTodayViewModel } from '#lib/features/dashboard/today/load.server.js';
import { buildTodayViewModel } from '#lib/features/dashboard/today/today-vm.js';
import {
	loadReportsViewModel,
	mapBudgetTracking,
	mapSpending
} from '#lib/features/insights/reports/load.server.js';
import { load as loadYear } from '../../../../routes/(app)/expenses/year/+page.server.js';
import { buildYearViewModel } from './year.js';

// config() reads every key; a Proxy answers undefined (the default) for all but these.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://backend.test' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

// The plan a page needs is not what is tested here.
vi.mock('#lib/server/guards.js', () => ({ requireFeature: () => Promise.resolve() }));

// The spending of a month is one number wherever it stands: the person's own share
// of what is shared, as on Budget.

type S = components['schemas'];
type Month = S['BudgetMonthSummaryResponse'];
type Year = S['BudgetYearSummaryResponse'];

/** A month with one plan item and one expense, and the percent of both that is the person's. */
const month = (monthStart: string, planned: number, actual: number, percent: number): Month => {
	const own = (v: number) => v * (percent / 100);
	return {
		monthStart,
		planned,
		actual,
		salary: 4000,
		myPlanned: own(planned),
		partnerPlanned: planned - own(planned),
		myActual: own(actual),
		partnerActual: actual - own(actual),
		pillarPlans: { fundamentals: planned, fun: 0 },
		pillarActuals: { fundamentals: actual, fun: 0 },
		myPillarPlans: { fundamentals: own(planned), fun: 0 },
		myPillarActuals: { fundamentals: own(actual), fun: 0 },
		partnerPillarPlans: { fundamentals: planned - own(planned), fun: 0 },
		partnerPillarActuals: { fundamentals: actual - own(actual), fun: 0 }
	};
};
const year = (of: number, months: Month[]): Year => {
	const sum = (key: 'planned' | 'actual' | 'salary' | 'myPlanned' | 'myActual') =>
		months.reduce((total, row) => total + row[key], 0);
	return {
		year: of,
		planned: sum('planned'),
		actual: sum('actual'),
		salary: sum('salary'),
		myPlanned: sum('myPlanned'),
		partnerPlanned: sum('planned') - sum('myPlanned'),
		myActual: sum('myActual'),
		partnerActual: sum('actual') - sum('myActual')
	};
};
/** The same rows from an answer that knows nothing of shares. */
const without = <R extends object>(row: R) =>
	Object.fromEntries(Object.entries(row).filter(([key]) => !/^(my|partner)[A-Z]/.test(key))) as R;

interface Answer {
	months: Month[];
	years: Year[];
	pillars: S['PillarPlanningSummaryResponse'][];
}
/** October is not shared; of November's 2,000 spent and 2,500 planned, `percent` is the person's. */
function answer(percent: number): Answer {
	const months = [month('2026-10-01', 1500, 1000, 100), month('2026-11-01', 2500, 2000, percent)];
	return {
		months,
		years: [year(2025, [month('2025-11-01', 2000, 1100, 100)]), year(2026, months)],
		pillars: [
			{
				pillar: 'fundamentals',
				targetAmount: 2400,
				plannedAmount: 2500,
				actualAmount: 2000,
				unplannedActualAmount: 0
			},
			{
				pillar: 'fun',
				targetAmount: 800,
				plannedAmount: 0,
				actualAmount: 0,
				unplannedActualAmount: 0
			}
		]
	};
}
const plain = (from: Answer): Answer => ({
	...from,
	months: from.months.map(without),
	years: from.years.map(without)
});

const now = new Date('2026-11-21T12:00:00Z');
const en = { locale: 'en', t: translator('en') } as const;

/** What the four pages make of one answer. */
function pages({ months, years, pillars }: Answer) {
	const reports = {
		monthlySummaries: months,
		latestMonthSummary: months.at(-1),
		latestPillarSummaries: pillars,
		cashFlow: []
	} as unknown as S['ReportsOverviewResponse'];
	const today = buildTodayViewModel(
		{
			portfolios: [],
			summaries: [],
			liveValues: [],
			performance: null,
			reports,
			budgetCurrency: 'EUR',
			goals: null,
			alerts: null,
			earnings: null,
			heldSymbols: null,
			activities: null,
			brief: null,
			guided: null
		} as never,
		{ ...en, now, today: '2026-11-21', range: '1M', greeting: '' } as never
	);
	const fmt = { ...en, currency: 'EUR', spendCurrency: 'EUR' };
	return {
		today: today.spending,
		focus: today.focusInput.budget,
		pulse: buildOverviewFigures({
			...en,
			dash: null,
			budgetCurrency: 'EUR',
			accountCurrency: 'EUR',
			performance: null,
			reports,
			rng: '12mo',
			now
		}),
		pulseLeft: mapHealthMetrics(null, reports, fmt),
		year: buildYearViewModel(months, years, 2026, fmt),
		reports: mapSpending(reports, fmt),
		pillars: mapBudgetTracking(reports, fmt).rows
	};
}

describe('an expense of 2,000 shared 60/40', () => {
	const shown = pages(answer(60));

	it('is 1,200 on Today, with what follows from it', () => {
		expect(shown.today).toMatchObject({ spent: 1200, planned: 1500, remaining: 300 });
		expect(shown.today.dailyAllowance).toBe(30);
		expect(shown.focus).toEqual({ spent: 1200, planned: 1500 });
	});

	it('is 1,200 on Pulse, in the figure, its change, its chart and what is left', () => {
		expect(shown.pulse.spendingThisMonth).toBe('€1,200.00');
		expect(shown.pulse.spendingPeriodPercent).toBe('+20.0% vs last month');
		expect(shown.pulse.spendingChart?.values).toEqual([1000, 1200]);
		expect(shown.pulseLeft).toMatchObject({
			budgetRemaining: '€300.00 left',
			spendingOnTrack: true
		});
		expect(shown.pulseLeft.budgetRemainingPct).toBeCloseTo(20);
	});

	it('is 1,200 in the year, in the month, the totals, the chart and the change on last year', () => {
		expect(shown.year.months[10]).toMatchObject({ spent: '€1,200.00', planned: '€1,500.00' });
		expect(shown.year.months[10].heatPct).toBe(100);
		expect(shown.year).toMatchObject({ totalSpent: '€2,200.00', totalPlanned: '€3,000.00' });
		expect(shown.year.values.slice(9, 11)).toEqual([1000, 1200]);
		expect(shown.year).toMatchObject({ yoySpent: '+100.00%', yoyPlanned: '+50.00%' });
	});

	it('is 1,200 in the reports, in the latest month, its change, its chart and its pillar', () => {
		expect(shown.reports.latestMonth).toBe('€1,200.00');
		expect(shown.reports.changeLabel).toBe('+20.0% vs last month');
		expect(shown.reports.chart?.values).toEqual([1000, 1200]);
		expect(shown.pillars[0]).toMatchObject({
			actual: '€1,200.00',
			planned: '€1,500.00',
			target: '€2,400.00',
			percent: 50
		});
	});
});

describe('shared rows with no partner saved', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('count with the own share on each page, which asks for no partner', async () => {
		const { months, years, pillars } = answer(60);
		const asked: string[] = [];
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			asked.push(url.pathname);
			if (url.pathname === '/v1/reports/overview')
				return Promise.resolve(
					Response.json({
						monthlySummaries: months,
						latestMonthSummary: months[1],
						latestPillarSummaries: pillars,
						cashFlow: [],
						portfolioStatistics: { sectorAllocations: [], stockAllocations: [] }
					})
				);
			if (url.pathname === '/v1/reports/expenses')
				return Promise.resolve(
					Response.json(url.searchParams.get('granularity') === 'year' ? years : months)
				);
			return Promise.resolve(Response.json({ error: true }, { status: 404 }));
		});
		const url = 'https://site.example/?year=2026';
		const event = {
			url: new URL(url),
			request: new Request(url),
			getClientAddress: () => '203.0.113.7',
			locals: {
				...en,
				session: {
					accessToken: 'token',
					auth: { userId: 'u', username: 'ana' },
					data: { flags: {} },
					get: () => undefined,
					getString: () => undefined,
					set: () => Promise.resolve(),
					remove: () => Promise.resolve(),
					save: () => Promise.resolve()
				}
			}
		} as unknown as RequestEvent;

		expect((await loadTodayViewModel(event, now)).spending).toMatchObject({
			spent: 1200,
			planned: 1500
		});
		const pulse = await loadOverviewViewModel(event, 'ana', now, '12mo');
		expect(pulse.spendingThisMonth).toContain('1,200.00');
		expect(pulse.healthMetrics.budgetRemaining).toContain('300.00');
		const spendingLog = (await loadYear(event as never)) as ReturnType<typeof buildYearViewModel>;
		expect(spendingLog.months[10].spent).toContain('1,200.00');
		const reports = await loadReportsViewModel(event, 'all', '/insights/reports', true);
		expect(reports.spending.latestMonth).toContain('1,200.00');
		expect(reports.budgetTracking.rows[0].actual).toContain('1,200.00');
		expect(asked.filter((path) => path.includes('partner'))).toEqual([]);
	});
});

describe('an account without a shared row', () => {
	it('sees what the full amounts say, to the last digit', () => {
		const nothingShared = answer(100);
		expect(pages(nothingShared)).toEqual(pages(plain(nothingShared)));
		expect(pages(nothingShared).today.spent).toBe(2000);
	});
});

describe('an answer that does not know the share', () => {
	it('counts in full', () => {
		const shown = pages(plain(answer(60)));
		expect(shown.today).toMatchObject({ spent: 2000, planned: 2500, remaining: 500 });
		expect(shown.pulse.spendingThisMonth).toBe('€2,000.00');
		expect(shown.pulseLeft.budgetRemaining).toBe('€500.00 left');
		expect(shown.year).toMatchObject({ totalSpent: '€3,000.00', yoySpent: '+172.73%' });
		expect(shown.reports.latestMonth).toBe('€2,000.00');
		expect(shown.pillars[0]).toMatchObject({ actual: '€2,000.00', planned: '€2,500.00' });
	});

	it('for one month counts every month in full: no change is between the two', () => {
		const half = answer(60);
		half.months[0] = without(half.months[0]);
		const shown = pages(half);
		expect(shown.pulse.spendingThisMonth).toBe('€2,000.00');
		expect(shown.pulse.spendingChart?.values).toEqual([1000, 2000]);
		expect(shown.pulseLeft.budgetRemaining).toBe('€500.00 left');
		expect(shown.reports.latestMonth).toBe('€2,000.00');
		expect(shown.reports.chart?.values).toEqual([1000, 2000]);
		expect(shown.year).toMatchObject({ totalSpent: '€3,000.00', yoySpent: '+172.73%' });
	});

	it('for last year counts this year in full too', () => {
		const half = answer(60);
		half.years[0] = without(half.years[0]);
		expect(pages(half).year).toMatchObject({ totalSpent: '€3,000.00', yoySpent: '+172.73%' });
	});

	it('for one pillar counts all pillars in full', () => {
		const half = answer(60);
		delete half.months[1].myPillarActuals.fun;
		expect(pages(half).pillars[0]).toMatchObject({ actual: '€2,000.00', planned: '€2,500.00' });
	});
});
