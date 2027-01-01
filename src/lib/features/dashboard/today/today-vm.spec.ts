import { describe, expect, it } from 'vitest';
import type { components } from '#lib/api/schema.js';
// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { translator } from '#lib/i18n/index.js';
import { PORTFOLIO_RANGES, parseRange } from '#lib/ranges.js';
import type { PlanningGoalOverview } from '../goals/types.js';
import {
	briefHeadline,
	buildTodayViewModel,
	countedPortfolios,
	type TodayOptions
} from './today-vm.js';
import { focusItems } from './focus.js';
import type { TodayRaw } from './types.js';

type S = components['schemas'];

const today = '2026-11-20';
const opts: TodayOptions = {
	range: '1M',
	today,
	now: new Date('2026-11-20T12:00:00Z'),
	t: translator('en'),
	locale: 'en',
	greeting: 'Good afternoon.'
};
const eur = { id: 'p1', name: 'A', baseCurrency: 'EUR' };
const usd = { id: 'p2', name: 'B', baseCurrency: 'USD' };

const points = [
	{ date: '2026-10-20', value: 100 },
	{ date: '2026-11-03', value: 105 },
	{ date: '2026-11-20', value: 110 }
];

function perf(
	pts: { date: string; value: number }[] | null,
	changes?: S['PortfolioPerformanceResponse']['changes']
): S['PortfolioPerformanceResponse'] {
	return { baseCurrency: 'USD', points: pts ?? [], changes };
}

function raw(over: Partial<TodayRaw> = {}): TodayRaw {
	return {
		portfolios: [eur, { ...eur, id: 'p3', baseCurrency: 'eur' }],
		performance: perf(points),
		summaries: null,
		reports: null,
		budgetCurrency: 'EUR',
		goals: null,
		alerts: null,
		earnings: null,
		heldSymbols: null,
		activities: null,
		brief: null,
		guided: { cardVisible: false, done: [] },
		...over
	};
}

function month(
	monthStart: string,
	planned: number,
	actual: number
): S['BudgetMonthSummaryResponse'] {
	return {
		monthStart,
		planned,
		actual,
		salary: 0,
		myPlanned: planned,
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

/** What of a shared month is the person's own. */
const mine = (myPlanned: number, myActual: number) => ({ myPlanned, myActual });

function reports(...months: S['BudgetMonthSummaryResponse'][]): S['ReportsOverviewResponse'] {
	return { monthlySummaries: months } as S['ReportsOverviewResponse'];
}

function goalItem(id: string, driftState: string, name = id, percentComplete = 0.1) {
	return {
		id,
		goal: { name },
		progress: { percentComplete, driftState }
	} as PlanningGoalOverview['items'] extends (infer I)[] | null ? I : never;
}

describe('range', () => {
	it('falls back to 1M for spending-style and unknown values', () => {
		for (const v of ['30d', 'ytd', null]) expect(parseRange(v, PORTFOLIO_RANGES, '1M')).toBe('1M');
		expect(parseRange('all', PORTFOLIO_RANGES, '1M')).toBe('ALL');
	});
});

describe('hero', () => {
	it('shows one total in the shared currency, ignoring the performance baseCurrency', () => {
		const { hero } = buildTodayViewModel(raw(), opts);
		expect(hero.state).toBe('ok');
		expect(hero.total).toEqual({ value: 110, currency: 'EUR' });
		expect(hero.delta?.fraction).toBeCloseTo(0.1);
		expect(hero.delta?.amount).toBe(10);
		expect(hero.subtotals).toEqual([]);
		expect(hero.stale).toBe(false);
	});

	it('shows per-currency subtotals and no total, delta or chart when mixed', () => {
		const { hero } = buildTodayViewModel(
			raw({
				portfolios: [eur, usd],
				summaries: [
					{ baseCurrency: 'USD', totalValue: 37630.22 },
					{ baseCurrency: 'EUR', totalValue: 61210.4 }
				]
			}),
			opts
		);
		expect(hero.state).toBe('mixed');
		expect(hero.total).toBeNull();
		expect(hero.delta).toBeNull();
		expect(hero.points).toEqual([]);
		expect(hero.subtotals).toEqual([
			{ value: 61210.4, currency: 'EUR' },
			{ value: 37630.22, currency: 'USD' }
		]);
	});

	it('falls back to the live total when there is no history (D12)', () => {
		const summaries = [
			{ baseCurrency: 'EUR', totalValue: 1000 },
			{ baseCurrency: 'EUR', totalValue: 250 }
		];
		for (const performance of [perf([])]) {
			const { hero } = buildTodayViewModel(raw({ performance, summaries }), opts);
			expect(hero.state).toBe('empty');
			expect(hero.total).toEqual({ value: 1250, currency: 'EUR' });
			expect(hero.delta).toBeNull();
		}
		const none = buildTodayViewModel(raw({ performance: perf([]) }), opts).hero;
		expect(none.state).toBe('empty');
		expect(none.total).toBeNull();
	});

	it('is an error, with the live total, when the performance fetch failed', () => {
		const { hero } = buildTodayViewModel(
			raw({ performance: null, summaries: [{ baseCurrency: 'EUR', totalValue: 300 }] }),
			opts
		);
		expect(hero.state).toBe('error');
		expect(hero.total).toEqual({ value: 300, currency: 'EUR' });
	});

	it('has no live total across currencies or without an account currency', () => {
		const eurUsd = [
			{ baseCurrency: 'EUR', totalValue: 100 },
			{ baseCurrency: 'USD', totalValue: 50 }
		];
		expect(
			buildTodayViewModel(raw({ performance: perf([]), summaries: eurUsd }), opts).hero.total
		).toBeNull();
		expect(
			buildTodayViewModel(
				raw({ portfolios: [], performance: perf([]), summaries: [eurUsd[0]] }),
				opts
			).hero.total
		).toBeNull();
	});

	it('is an error when a mixed account has no summaries', () => {
		const { hero } = buildTodayViewModel(raw({ portfolios: [eur, usd], summaries: null }), opts);
		expect(hero.state).toBe('error');
	});

	it('is sparse with two points: points, no delta', () => {
		const { hero } = buildTodayViewModel(raw({ performance: perf(points.slice(1)) }), opts);
		expect(hero.state).toBe('sparse');
		expect(hero.points).toHaveLength(2);
		expect(hero.delta).toBeNull();
	});

	it('errors when the portfolios fetch failed', () => {
		expect(buildTodayViewModel(raw({ portfolios: null }), opts).hero.state).toBe('error');
	});

	it('is stale after 4 days: no delta, the live total when present (D12)', () => {
		const old = [
			{ date: '2026-11-08', value: 100 },
			{ date: '2026-11-10', value: 105 },
			{ date: '2026-11-14', value: 110 }
		];
		const live = buildTodayViewModel(
			raw({ performance: perf(old), summaries: [{ baseCurrency: 'EUR', totalValue: 130 }] }),
			opts
		).hero;
		expect(live.stale).toBe(true);
		expect(live.delta).toBeNull();
		expect(live.points).toEqual([]);
		expect(live.total).toEqual({ value: 130, currency: 'EUR' });
		const noLive = buildTodayViewModel(raw({ performance: perf(old) }), opts).hero;
		expect(noLive.stale).toBe(true);
		expect(noLive.total).toEqual({ value: 110, currency: 'EUR' });
		expect(noLive.asOf).toBe('2026-11-14');
	});
});

describe('hero: the live total ends the line', () => {
	const summaries = [
		{ baseCurrency: 'EUR', totalValue: 12000.5 },
		{ baseCurrency: 'EUR', totalValue: 6153.42 }
	];
	const history = [
		{ date: '2026-10-20', value: 18881.4 },
		{ date: '2026-11-03', value: 18500 },
		{ date: '2026-11-19', value: 18247.37 }
	];
	const build = (over: Partial<TodayRaw> = {}) =>
		buildTodayViewModel(raw({ performance: perf(history), summaries, ...over }), opts).hero;

	it('shows the live total, with the change from the first point to it', () => {
		const hero = build();
		expect(hero.total?.value).toBeCloseTo(18153.92, 2);
		expect(hero.asOf).toBe(today);
		expect(hero.delta?.amount).toBeCloseTo(-727.48, 2);
		expect(hero.delta?.fraction).toBeCloseTo(-727.48 / 18881.4, 6);
		expect(hero.points).toHaveLength(4);
		expect(hero.points.at(-1)).toEqual({ date: today, value: hero.total?.value });
		expect(hero.chartSummary).toBe('Portfolio down 3.9% over 1 month');
		expect(hero.note).toBeNull();
	});

	it('replaces a point recorded today', () => {
		const hero = build({ performance: perf([...history, { date: today, value: 18200 }]) });
		expect(hero.points).toHaveLength(4);
		expect(hero.points.at(-1)).toEqual({ date: today, value: hero.total?.value });
		expect(hero.delta?.amount).toBeCloseTo(-727.48, 2);
	});

	it('counts the live end towards a trend', () => {
		const hero = build({ performance: perf(history.slice(1)) });
		expect(hero.state).toBe('ok');
		expect(hero.delta).not.toBeNull();
	});

	it('stays sparse with one recorded point, with a neutral chart name', () => {
		const hero = build({ performance: perf(history.slice(2)) });
		expect(hero.state).toBe('sparse');
		expect(hero.points).toHaveLength(2);
		expect(hero.delta).toBeNull();
		expect(hero.chartSummary).toBe('Portfolio performance');
	});

	it('shows no change and no live end while a holding has no price', () => {
		const hero = build({ summaries: [{ ...summaries[0], unpriced: ['BND'] }, summaries[1]] });
		expect(hero.total?.value).toBeCloseTo(18153.92, 2);
		expect(hero.asOf).toBe(today);
		expect(hero.delta).toBeNull();
		expect(hero.points).toEqual(history);
		expect(hero.chartSummary).toBe('Portfolio performance');
		expect(hero.note).toBe('Without BND: it has no price right now');
	});

	it('names each unpriced symbol once across portfolios', () => {
		const note = (a: string[], b: string[]) =>
			build({
				summaries: [
					{ ...summaries[0], unpriced: a },
					{ ...summaries[1], unpriced: b }
				]
			}).note;
		expect(note(['BND'], ['bnd'])).toBe('Without BND: it has no price right now');
		expect(note(['BND'], ['BND', 'VTI'])).toBe('Without BND and VTI: they have no price right now');
	});

	it('keeps the note beside a live figure with stale, missing or mixed history', () => {
		const unpriced = [{ ...summaries[0], unpriced: ['BND'] }];
		const note = 'Without BND: it has no price right now';
		const old = perf([{ date: '2026-11-01', value: 100 }]);
		expect(build({ summaries: unpriced, performance: old }).note).toBe(note);
		expect(build({ summaries: unpriced, performance: perf([]) }).note).toBe(note);
		expect(build({ summaries: unpriced, portfolios: [eur, usd] }).note).toBe(note);
	});

	it('has no note beside a recorded figure', () => {
		const hero = build({
			portfolios: [],
			summaries: [{ ...summaries[0], unpriced: ['BND'] }]
		});
		expect(hero.total?.value).toBe(18247.37);
		expect(hero.asOf).toBe('2026-11-19');
		expect(hero.note).toBeNull();
	});
});

describe('spending', () => {
	it('reads this month: remaining, days left, daily allowance', () => {
		const { spending } = buildTodayViewModel(
			raw({ reports: reports(month('2026-11-01', 2000, 1587)) }),
			opts
		);
		expect(spending).toMatchObject({
			state: 'ok',
			currency: 'EUR',
			remaining: 413,
			daysLeft: 11,
			month: '2026-11'
		});
		expect(spending.dailyAllowance).toBeCloseTo(37.545, 3);
	});

	it('has no budget when nothing is planned and nothing spent', () => {
		const vm = buildTodayViewModel(raw({ reports: reports(month('2026-11-01', 0, 0)) }), opts);
		expect(vm.spending.state).toBe('no-budget');
		expect(vm.focusInput.budget).toBeNull();
	});

	it.each([
		['all of it is the partner’s', { ...month('2026-11-01', 2000, 1587), ...mine(0, 0) }, 0],
		['only the plan is the partner’s', { ...month('2026-11-01', 2000, 1587), ...mine(0, 90) }, 90],
		['it was spent without a plan', month('2026-11-01', 0, 50), 50]
	])('shows the figures when %s', (_name, summary, spent) => {
		const vm = buildTodayViewModel(raw({ reports: reports(summary) }), opts);
		expect(vm.spending).toMatchObject({ state: 'ok', planned: 0, spent, dailyAllowance: null });
		expect(focusItems(vm.focusInput, today, new Set()).filter((i) => i.kind === 'budget')).toEqual(
			[]
		);
	});

	it('never shows last month on the 1st', () => {
		const first = { ...opts, today: '2026-12-01', now: new Date('2026-12-01T09:00:00Z') };
		const { spending } = buildTodayViewModel(
			raw({ reports: reports(month('2026-11-01', 2000, 1587)) }),
			first
		);
		expect(spending.state).toBe('no-budget');
		expect(spending.month).toBe('2026-12');
		expect(spending.spent).toBe(0);
	});

	it('errors when reports failed', () => {
		expect(buildTodayViewModel(raw(), opts).spending.state).toBe('error');
	});

	it.each([
		[
			'en',
			'The free plan’s reports for this month are used up, and what comes from them is missing here. They start again on the 1st of December 2026.'
		],
		[
			'pt-PT',
			'Os relatórios do plano gratuito deste mês esgotaram-se e falta aqui o que depende deles. Recomeçam no dia 1 de dezembro de 2026.'
		]
	] as const)('says when the reports start again, once they are used up (%s)', (locale, usedUp) => {
		const { spending } = buildTodayViewModel(raw({ reportsBack: 'December 2026' }), {
			...opts,
			locale,
			t: translator(locale)
		});
		expect(spending).toMatchObject({ state: 'used-up', usedUp });
	});
});

describe('focus wiring', () => {
	it('upper-cases and de-duplicates held symbols and passes setup through', () => {
		const guided = { cardVisible: true, done: ['add_holding' as const] };
		const { focusInput } = buildTodayViewModel(
			raw({ heldSymbols: ['aapl', 'AAPL', 'msft'], guided }),
			opts
		);
		expect(focusInput.heldSymbols).toEqual(['AAPL', 'MSFT']);
		expect(focusInput.setup).toEqual(guided);
	});

	it('passes unknown setup (a failed progress read) through as null', () => {
		expect(buildTodayViewModel(raw({ guided: null }), opts).focusInput.setup).toBeNull();
	});

	it('turns failed alerts, earnings and goals into empty lists', () => {
		const { focusInput } = buildTodayViewModel(raw(), opts);
		expect(focusInput.alerts).toEqual([]);
		expect(focusInput.earnings).toEqual([]);
		expect(focusInput.goals).toEqual([]);
	});

	it('feeds the budget when this month has one', () => {
		const { focusInput } = buildTodayViewModel(
			raw({ reports: reports(month('2026-11-01', 2000, 1587)) }),
			opts
		);
		expect(focusInput.budget).toEqual({ spent: 1587, planned: 2000 });
	});
});

describe('goals tile', () => {
	it('shows 3 rows, behind first', () => {
		const goals: PlanningGoalOverview = {
			items: [
				goalItem('a', 'onTrack'),
				goalItem('b', 'ahead'),
				goalItem('c', 'behind'),
				goalItem('d', 'onTrack')
			],
			totalCurrentValue: 0,
			totalTargetAmount: 0,
			activeGoalCount: 4,
			isPro: true
		};
		const { goals: tile, focusInput } = buildTodayViewModel(raw({ goals }), opts);
		expect(tile.state).toBe('ok');
		expect(tile.rows).toHaveLength(3);
		expect(tile.rows[0].driftState).toBe('behind');
		expect(tile.behind).toBe(1);
		expect(tile.active).toBe(4);
		expect(focusInput.goals).toHaveLength(4);
	});

	it('keeps percentComplete as the backend 0–1 fraction', () => {
		const goals: PlanningGoalOverview = {
			items: [goalItem('a', 'behind', 'House', 0.4333)],
			totalCurrentValue: 0,
			totalTargetAmount: 0,
			activeGoalCount: 1,
			isPro: true
		};
		expect(buildTodayViewModel(raw({ goals }), opts).goals.rows[0].fraction).toBe(0.4333);
	});

	it('is error when null and empty with no goals', () => {
		expect(buildTodayViewModel(raw(), opts).goals.state).toBe('error');
		const empty = {
			items: null,
			totalCurrentValue: 0,
			totalTargetAmount: 0,
			activeGoalCount: 0,
			isPro: false
		};
		expect(buildTodayViewModel(raw({ goals: empty }), opts).goals.state).toBe('empty');
	});
});

describe('recent activity', () => {
	const item: S['UserActivityResponse'] = {
		id: 'a1',
		userId: 'u1',
		type: 'stock_added',
		title: 'Added AAPL',
		subtitle: '',
		isGrowth: true,
		symbol: '',
		createdAt: '2026-11-20T09:00:00Z'
	};

	it('is an error to retry when the fetch failed, never empty', () => {
		expect(buildTodayViewModel(raw({ activities: null }), opts).activity).toEqual({
			state: 'error',
			groups: []
		});
	});

	it('is empty only for a successful empty feed', () => {
		expect(buildTodayViewModel(raw({ activities: [] }), opts).activity).toEqual({
			state: 'empty',
			groups: []
		});
	});

	it('groups a non-empty feed by day', () => {
		const { activity } = buildTodayViewModel(raw({ activities: [item] }), opts);
		expect(activity.state).toBe('ok');
		expect(activity.groups.map((g) => g.label)).toEqual(['Today']);
	});
});

describe('countedPortfolios (I4)', () => {
	const me = 'AAAA-1';
	const p = (id: string, over: Record<string, unknown> = {}) => ({
		id,
		name: id,
		baseCurrency: 'EUR',
		ownerUserId: me,
		mode: 'actual',
		...over
	});

	it('keeps owned, actual, unarchived portfolios, matching the owner id case-insensitively', () => {
		expect(countedPortfolios([p('a'), p('b')], 'aaaa-1').map((x) => x.id)).toEqual(['a', 'b']);
	});

	it('drops hypothetical clones, shared-with-me and archived portfolios', () => {
		const items = [
			p('own'),
			p('clone', { mode: 'hypothetical', baseCurrency: 'USD' }),
			p('shared', { ownerUserId: 'BBBB-2', baseCurrency: 'USD' }),
			p('old', { archivedAt: '2026-05-01T00:00:00Z' })
		];
		expect(countedPortfolios(items, me).map((x) => x.id)).toEqual(['own']);
	});

	it('counts nothing without a user id, and tolerates a null list', () => {
		expect(countedPortfolios([p('a')], '')).toEqual([]);
		expect(countedPortfolios(null, me)).toEqual([]);
	});

	it('a hypothetical USD clone does not make an EUR account mixed', () => {
		const items = [p('own'), p('clone', { mode: 'hypothetical', baseCurrency: 'USD' })];
		const { hero } = buildTodayViewModel(
			raw({
				portfolios: countedPortfolios(items, me),
				summaries: [{ baseCurrency: 'EUR', totalValue: 6000 }]
			}),
			opts
		);
		expect(hero.state).toBe('ok');
		expect(hero.subtotals).toEqual([]);
		expect(hero.total?.currency).toBe('EUR');
	});
});

describe('summary (D13)', () => {
	const day = (percent: number, toDate = today) => ({
		day: { percent, absolute: 1, fromDate: '2026-11-19', toDate, basis: 'previousTradingDay' }
	});
	const withDay = (percent: number, toDate = today, extra: Partial<TodayRaw> = {}) =>
		raw({ performance: perf(points, day(percent, toDate)), ...extra });
	const brief = { headline: 'Technology leads sell-off' };

	it('joins the portfolio and brief clauses', () => {
		expect(buildTodayViewModel(withDay(0.012, today, { brief }), opts).summary).toBe(
			'Your portfolio rose 1.2% today. Technology leads sell-off.'
		);
	});

	it('has the portfolio clause alone without a brief', () => {
		expect(buildTodayViewModel(withDay(0.012), opts).summary).toBe(
			'Your portfolio rose 1.2% today.'
		);
	});

	it('says fell and was flat', () => {
		expect(buildTodayViewModel(withDay(-0.012), opts).summary).toBe(
			'Your portfolio fell 1.2% today.'
		);
		expect(buildTodayViewModel(withDay(0), opts).summary).toBe('Your portfolio was flat today.');
	});

	it('drops the portfolio clause when the day is not today', () => {
		expect(buildTodayViewModel(withDay(0.012, '2026-11-19', { brief }), opts).summary).toBe(
			'Technology leads sell-off.'
		);
	});

	it('drops the portfolio clause when mixed or stale', () => {
		const mixed = withDay(0.012, today, { portfolios: [eur, usd], brief });
		expect(buildTodayViewModel(mixed, opts).summary).toBe('Technology leads sell-off.');
		const stalePts = [
			{ date: '2026-11-08', value: 100 },
			{ date: '2026-11-10', value: 105 },
			{ date: '2026-11-14', value: 110 }
		];
		const stale = raw({ performance: perf(stalePts, day(0.012)), brief });
		expect(buildTodayViewModel(stale, opts).summary).toBe('Technology leads sell-off.');
	});

	describe('beside a live total', () => {
		const one = (totalValue: number, dayChange?: number | null) => ({
			baseCurrency: 'EUR',
			totalValue,
			dayChange
		});
		// The recorded day says it rose 1.2%: the live prices are what count.
		const summaryOf = (summaries: TodayRaw['summaries'], over: Partial<TodayRaw> = {}) =>
			buildTodayViewModel(withDay(0.012, today, { summaries, brief, ...over }), opts).summary;
		const brieflyOnly = 'Technology leads sell-off.';

		it('measures the day change of the live prices against the previous close', () => {
			expect(summaryOf([one(18048.83, -227.5)], { brief: null })).toBe(
				'Your portfolio fell 1.2% today.'
			);
		});

		it('sums the portfolios instead of averaging their percentages', () => {
			// -9.1% and +11.1% average to +1.0%; together they lost 800 of 10,800.
			expect(summaryOf([one(9000, -900), one(1000, 100)], { brief: null })).toBe(
				'Your portfolio fell 7.4% today.'
			);
		});

		it('needs no recorded point before today', () => {
			const performance = perf([{ date: today, value: 18100 }], day(0.012));
			expect(summaryOf([one(10100, 100)], { performance, brief: null })).toBe(
				'Your portfolio rose 1.0% today.'
			);
		});

		it.each([
			['a summary lacks the day change', [one(12000, -10), one(6000)]],
			['the day change is null', [one(12000, null)]],
			['there was nothing at the previous close', [one(100, 100)]],
			['a holding has no price', [{ ...one(12000, -10), unpriced: ['BND'] }]]
		])('leaves the sentence out when %s', (_, summaries) => {
			expect(summaryOf(summaries)).toBe(brieflyOnly);
			expect(buildTodayViewModel(withDay(0.012, today, { summaries }), opts).summary).toBeNull();
		});

		it('leaves the sentence out when the day is not today, and keeps the headline', () => {
			const performance = perf(points, day(0.012, '2026-11-19'));
			expect(summaryOf([one(18048.83, -227.5)], { performance })).toBe(brieflyOnly);
		});
	});

	it('does not double a full stop', () => {
		const vm = buildTodayViewModel(
			withDay(0.012, today, { brief: { headline: 'Is it over?' } }),
			opts
		);
		expect(vm.summary).toBe('Your portfolio rose 1.2% today. Is it over?');
	});

	it('is null with neither clause', () => {
		expect(buildTodayViewModel(raw(), opts).summary).toBeNull();
	});
});

describe('briefHeadline', () => {
	it('takes the first story or highlight when it is 90 characters or fewer', () => {
		const items = [
			{ kind: 'earnings', text: 'X reports' },
			{ kind: 'story', text: 'Technology leads sell-off' }
		];
		expect(briefHeadline(items)).toBe('Technology leads sell-off');
		expect(briefHeadline([{ kind: 'highlight', text: 'a'.repeat(90) }])).toBe('a'.repeat(90));
	});

	it('is null for 91 characters, no items or no story', () => {
		expect(briefHeadline([{ kind: 'story', text: 'a'.repeat(91) }])).toBeNull();
		expect(briefHeadline([])).toBeNull();
		expect(briefHeadline(null)).toBeNull();
		expect(briefHeadline([{ kind: 'earnings', text: 'x' }])).toBeNull();
	});
});

describe('greeting', () => {
	it('names the user', () => {
		const vm = buildTodayViewModel(raw(), { ...opts, greeting: 'Good afternoon, Ana.' });
		expect(vm.greeting).toBe('Good afternoon, Ana.');
	});
});
