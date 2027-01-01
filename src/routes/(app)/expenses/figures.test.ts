import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	page: { url: new URL('https://norviq.test/expenses'), data: { locale: 'en' } }
}));
vi.mock('$app/state', () => state);
vi.mock('$app/forms', () => ({ enhance: () => ({}) }));
vi.mock('#lib/server/env.js', () => ({ config: () => ({ backendURL: 'http://api.test' }) }));

import { loadPlannerViewModel } from '#lib/features/money/expenses/planner.server.js';
import type { PlannerViewModel } from '#lib/features/money/expenses/vm.js';
import BudgetPage from './+page.svelte';

// What the Budget page says for months the backend answers differently about:
// planned or not, shared or not, without a budget, or with a part that fails.

const id = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const otherID = '9f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const FAILS = new Response(null, { status: 503 });

const snapshot = {
	id,
	monthStart: '2026-11-01',
	currencyCode: 'EUR',
	revision: 1,
	netSalary: 4000,
	targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 },
	alertsEnabled: true,
	alertOnUnbudgeted: false
};
const planItem = (over: object) => ({
	id: 'i1',
	snapshotId: id,
	title: 'Rent',
	pillar: 'fundamentals',
	plannedAmount: 1250,
	targetType: 'fixed',
	reallocationEligible: false,
	...over
});
const report = {
	monthStart: '2026-11-01',
	salary: 4000,
	planned: 2050,
	actual: 1950.5,
	pillarPlans: { fundamentals: 1250, fun: 800 },
	pillarActuals: { fundamentals: 1000, fun: 950.5 }
};
const expense = (over: object) => ({
	id: 'e1',
	title: 'Concert',
	amount: 950.5,
	occurredOn: '2026-11-07',
	pillar: 'fun',
	splitMode: 'personal',
	userSharePercent: 100,
	...over
});

/** The backend, by path. A snapshot read for one month has "?month" after its path. */
let answers: Record<string, unknown>;

beforeEach(() => {
	state.page.data.locale = 'en';
	answers = {
		'/v1/budget/snapshots?month': [snapshot],
		'/v1/budget/snapshots': [snapshot],
		'/v1/reports/expenses': [report],
		'/v1/expenses': [expense({})],
		'/v1/budget/items': [planItem({})],
		'/v1/reports/suggestions': { suggestions: [] }
	};
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.stubGlobal('fetch', (input: Request | URL, init?: RequestInit) => {
		const { pathname, searchParams } = new URL(new Request(input, init).url);
		const month = pathname === '/v1/budget/snapshots' && searchParams.has('month');
		const answer = answers[pathname + (month ? '?month' : '')] ?? null;
		return Promise.resolve(answer instanceof Response ? answer.clone() : Response.json(answer));
	});
});

const load = (isPro = true, month = '2026-11') =>
	loadPlannerViewModel(
		{
			url: new URL('https://norviq.test/expenses'),
			request: new Request('https://norviq.test/expenses'),
			locals: { locale: state.page.data.locale, session: { accessToken: 't' } },
			getClientAddress: () => '192.0.2.1'
		} as never,
		month,
		isPro
	);

/** The text the page shows, without its tags. */
function text(vm: PlannerViewModel): string {
	const { body } = render(
		BudgetPage as never,
		{
			props: { data: { vm, features: {}, taxTeaser: new Promise(() => {}) }, form: null }
		} as never
	) as { body: string };
	return body
		.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ');
}
const shown = async (isPro?: boolean) => text(await load(isPro));

describe('a month without a budget', () => {
	beforeEach(() => {
		answers['/v1/budget/snapshots?month'] = [];
		// The report has one row for each budget, so none here.
		answers['/v1/reports/expenses'] = [];
		answers['/v1/budget/items'] = [planItem({ snapshotId: otherID, title: 'Rent of July' })];
	});

	it('does not list the plan items of other months', async () => {
		const page = await shown();
		expect(page).not.toContain('Rent of July');
		expect(page).toContain('No plan items yet.');
	});

	it('prints amounts in the currency of the latest budget, which its expenses are in', async () => {
		const page = await shown();
		expect(page).toContain('€950.50');
		expect(page).not.toContain('$');
	});

	it('prints a dash and no currency when there never was a budget', async () => {
		answers['/v1/budget/snapshots'] = [];
		const page = await shown();
		expect(page).toContain('950.50 —');
		expect(page).not.toMatch(/[$€]/);
	});

	it('counts the expenses it lists as spent', async () => {
		expect(await load()).toMatchObject({ spentTotal: '€950.50' });
	});
});

describe('a budget that could not be loaded', () => {
	beforeEach(() => {
		answers['/v1/budget/snapshots?month'] = FAILS;
		answers['/v1/budget/items'] = [
			planItem({}),
			planItem({ id: 'i2', snapshotId: otherID, title: 'Rent of July' })
		];
	});

	it('says so, and lists no plan items', async () => {
		const page = await shown();
		expect(page).toContain('Could not load the budget for November 2026.');
		expect(page).not.toContain('Rent of July');
		expect(page).not.toContain('No plan items yet.');
	});

	it('does not say that there are no goals', async () => {
		expect(await shown()).not.toContain('No goal set');
	});

	it('prints amounts with a dash instead of a currency', async () => {
		const page = await shown();
		expect(page).toContain('1,950.50 —');
		expect(page).not.toMatch(/[$€]/);
	});

	it('says so in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Não foi possível carregar o orçamento de novembro de 2026.');
	});
});

describe('a month report that could not be loaded', () => {
	beforeEach(() => {
		answers['/v1/reports/expenses'] = FAILS;
	});

	it('says so, and prints no amount for it', async () => {
		const page = await shown();
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).not.toContain('€0.00');
		expect(await load()).toMatchObject({ spentTotal: '', plannedTotal: '' });
	});

	it('keeps the rest of the page', async () => {
		const page = await shown();
		for (const part of ['€4,000.00', 'Concert', 'Rent', '€1,250.00', '€2,000.00'])
			expect(page).toContain(part);
	});

	it('says so in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Não foi possível carregar os gastos de novembro de 2026.');
	});
});

describe('spending shared with a partner', () => {
	const shared = {
		...report,
		myPlanned: 1425,
		myActual: 1450.5,
		myPillarPlans: { fundamentals: 625, fun: 800 },
		myPillarActuals: { fundamentals: 500, fun: 950.5 }
	};
	const line = 'Your share of shared spending';

	beforeEach(() => {
		answers['/v1/reports/expenses'] = [shared];
		answers['/v1/expenses/partner'] = { displayName: 'Partner' };
	});

	it('counts the person’s own share, in the total and in the pillars, and says so', async () => {
		const vm = await load();
		expect(vm).toMatchObject({ spentTotal: '€1,450.50', plannedTotal: '€1,425.00' });
		expect(vm.pillars[0]).toMatchObject({
			spent: '€500.00',
			planned: '€625.00',
			left: '€1,500.00'
		});
		expect(text(vm)).toContain(line);
	});

	it('keeps the full amount on a single row', async () => {
		answers['/v1/expenses'] = [expense({ splitMode: 'shared', userSharePercent: 50 })];
		expect((await load()).activity[0].amount).toBe('−€950.50');
	});

	it('says it in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('A sua parte dos gastos partilhados');
	});

	it('says it without a partner too, when the share is not the whole', async () => {
		expect(await shown(false)).toContain(line);
	});

	it('does not say it when nothing is shared and there is no partner', async () => {
		answers['/v1/reports/expenses'] = [
			{
				...report,
				myPlanned: report.planned,
				myActual: report.actual,
				myPillarPlans: report.pillarPlans,
				myPillarActuals: report.pillarActuals
			}
		];
		expect(await shown(false)).not.toContain(line);
	});

	it('counts the full amounts, and does not say it, when the answer has no shares', async () => {
		answers['/v1/reports/expenses'] = [report];
		const vm = await load();
		expect(vm).toMatchObject({ spentTotal: '€1,950.50', plannedTotal: '€2,050.00' });
		expect(text(vm)).not.toContain(line);
	});

	it('counts the own share of the listed expenses in a month without a budget', async () => {
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		answers['/v1/expenses'] = [
			expense({ amount: 100, splitMode: 'shared', userSharePercent: 40 }),
			expense({ id: 'e2', amount: 10 })
		];
		const vm = await load();
		expect(vm.spentTotal).toBe('€50.00');
		expect(vm.pillars.find((p) => p.key === 'fun')?.spent).toBe('€50.00');
		expect(text(vm)).toContain(line);
	});
});

describe('spending against the plan', () => {
	it('says by how much the plan is exceeded, in words', async () => {
		answers['/v1/reports/expenses'] = [{ ...report, planned: 1800 }];
		const vm = await load();
		expect(vm).toMatchObject({ overPlan: '€150.50', plannedTotal: '€1,800.00' });
		expect(text(vm)).toContain('€150.50 over plan');
		expect(text(vm)).not.toContain('100% used');
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('150,50 € acima do plano');
	});

	it('is not over at exactly the plan, whatever the sum of the cents came to', async () => {
		answers['/v1/reports/expenses'] = [{ ...report, planned: 0.3, actual: 0.1 + 0.2 }];
		expect(await load()).toMatchObject({ overPlan: '', spentPct: 100 });
	});

	it('says that nothing is planned, without a zero and a share', async () => {
		answers['/v1/reports/expenses'] = [{ ...report, planned: 0, pillarPlans: {} }];
		const page = await shown();
		expect(page).toContain('Nothing planned yet');
		expect(page).not.toMatch(/of €0.00|% used/);
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Ainda nada planeado');
	});

	it('keeps the salary apart from the plan', async () => {
		const page = await shown();
		expect(page).toContain('of €2,050.00 planned');
		expect(page).toContain('Net salary €4,000.00');
	});
});

describe('spending without a plan item', () => {
	const row = (over: object) => ({
		id: 'i1',
		title: 'Dining',
		targetAmount: 100,
		actualAmount: 130,
		driftAmount: 30,
		driftPercent: 30,
		level: 'red',
		allocationKind: 'expense',
		reallocationEligible: false,
		...over
	});
	const unplanned = { targetAmount: 0, actualAmount: 50, driftAmount: 50, driftPercent: null };

	beforeEach(() => {
		answers[`/v1/budget/snapshots/${id}/drift`] = {
			snapshotId: id,
			revision: 1,
			currencyCode: 'EUR',
			totalLevel: 'green',
			totalTarget: 2050,
			totalActual: 1950.5,
			totalDriftAmount: -99.5,
			totalDriftPercent: -4.9,
			lostInvestmentCapital: 0,
			investmentContributionTarget: 0,
			categories: [
				row({}),
				row({ ...unplanned, id: 'unbudgeted-category:c1', title: 'Unbudgeted spending' })
			]
		};
	});

	it('reads "Not in plan", neutral, and leaves the level of the server alone', async () => {
		const vm = await load();
		expect(vm.drift?.categories).toMatchObject([
			{ inPlan: true, level: 'red', levelLabel: 'Over threshold' },
			{ inPlan: false, level: 'red', levelLabel: 'Not in plan' }
		]);
		expect(text(vm)).toContain('Unbudgeted spending Not in plan €50.00 — €50.00');
		const { body } = render(
			BudgetPage as never,
			{
				props: { data: { vm, features: {}, taxTeaser: new Promise(() => {}) }, form: null }
			} as never
		) as { body: string };
		expect(body.match(/class="[^"]*budget-status-red/g)).toHaveLength(1);
	});

	it('says it in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Gastos sem orçamento Fora do plano 50,00 €');
	});

	it('keeps the name of an expense that has the words of a label', async () => {
		state.page.data.locale = 'pt-PT';
		answers[`/v1/budget/snapshots/${id}/drift`] = {
			...(answers[`/v1/budget/snapshots/${id}/drift`] as object),
			categories: [row({ ...unplanned, id: 'unbudgeted-title:groceries', title: 'Groceries' })]
		};
		expect(await shown()).toContain('Groceries Fora do plano');
	});
});

describe('the figures under the spending', () => {
	it('sums the goals of the table, and takes the spending off', async () => {
		const vm = await load();
		expect(vm).toMatchObject({
			goalsTotal: '€4,000.00',
			leftOfGoals: '€2,049.50',
			overGoals: false
		});
		expect(text(vm)).toContain(
			'Net salary €4,000.00 Goals €4,000.00 Planned €2,050.00 Left of goals €2,049.50'
		);
	});

	it('leaves out the part of the salary that has no goal', async () => {
		answers['/v1/budget/snapshots?month'] = [
			{ ...snapshot, targetShares: { fundamentals: 0.5, futureYou: 0, fun: 0.2 } }
		];
		expect(await load()).toMatchObject({ goalsTotal: '€2,800.00', leftOfGoals: '€849.50' });
	});

	it('adds goals that were rounded to the cent', async () => {
		answers['/v1/budget/snapshots?month'] = [
			{
				...snapshot,
				netSalary: 1000.01,
				targetShares: { fundamentals: 1 / 3, futureYou: 1 / 3, fun: 1 / 3 }
			}
		];
		const vm = await load();
		expect(vm.pillars.map((p) => p.target)).toEqual(['€333.34', '€333.34', '€333.34']);
		expect(vm.goalsTotal).toBe('€1,000.02');
	});

	it('says by how much the goals are exceeded, in words', async () => {
		answers['/v1/reports/expenses'] = [{ ...report, actual: 4100.25 }];
		expect(await shown()).toContain('Left of goals €100.25 over');
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Resta dos objetivos 100,25 € acima');
	});

	it('shows dashes without a goal, and nothing left that is not known', async () => {
		answers['/v1/reports/expenses'] = FAILS;
		expect(await shown()).toContain('Goals €4,000.00 Planned — Left of goals —');
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		expect(await shown()).toContain('Net salary — Goals — Planned — Left of goals —');
	});
});

describe('the table of pillars', () => {
	const custom = 'casa-de-férias-da-família-em-tavira';
	beforeEach(() => {
		answers['/v1/budget/snapshots?month'] = [
			{
				...snapshot,
				targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.1, [custom]: 0.1, gifts: 0 }
			}
		];
		answers['/v1/reports/expenses'] = [
			{
				...report,
				pillarPlans: { fundamentals: 1250, fun: 800 },
				pillarActuals: { fundamentals: 1700, fun: 950.5, [custom]: 40, gifts: 15 }
			}
		];
	});

	it('tells the share of each goal that is spent, above 100 over the goal', async () => {
		const { pillars } = await load();
		const by = (key: string) => pillars.find((p) => p.key === key);
		expect(by('fundamentals')).toMatchObject({ spentShare: 85, overspent: false });
		expect(by('fun')).toMatchObject({ spentShare: 238, overspent: true, left: '€550.50' });
		expect(by(custom)).toMatchObject({ spentShare: 10, isCustom: true });
		expect(by('gifts')).toMatchObject({ spentShare: null, target: '', left: '', spent: '€15.00' });
	});

	it('says it in words, also in Portuguese', async () => {
		expect(await shown()).toContain('€400.00 €800.00 €950.50 €550.50 over');
		state.page.data.locale = 'pt-PT';
		const page = await shown();
		for (const part of ['Pilares', '550,50 € acima', 'Sem objetivo definido', '15,00 € gastos'])
			expect(page).toContain(part);
	});
});

it('names the pillar of an expense as the table does, so that the filter finds it', async () => {
	const key = 'casa-de-férias';
	answers['/v1/budget/snapshots?month'] = [
		{ ...snapshot, targetShares: { ...snapshot.targetShares, [key]: 0.1 } }
	];
	answers['/v1/expenses'] = [
		expense({ pillar: key }),
		expense({ id: 'e2', pillar: 'futureYou' }),
		expense({ id: 'e3', pillar: 'fundamentals' })
	];
	const vm = await load();
	const label = (of: string) => vm.pillars.find((p) => p.key === of)?.label;
	expect(vm.activity.map((item) => item.pillar)).toEqual([
		label(key),
		label('futureYou'),
		label('fundamentals')
	]);
	expect(label(key)).toBeTruthy();
});

describe('the latest expenses', () => {
	const many = (n: number) =>
		Array.from({ length: n }, (_, i) => expense({ id: 'e' + i, title: 'Expense ' + i }));

	it('says how many of the month it lists and searches', async () => {
		answers['/v1/expenses'] = many(13);
		expect(await shown()).toContain('The latest 12 of the month');
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('As últimas 12 do mês');
	});

	it('does not say it when it lists all of them', async () => {
		answers['/v1/expenses'] = many(12);
		expect(await shown()).not.toContain('The latest');
	});

	it('says that they could not be loaded, not that there are none', async () => {
		answers['/v1/expenses'] = FAILS;
		const page = await shown();
		expect(page).toContain('Could not load recent activity.');
		expect(page).not.toContain('Nothing logged');
	});

	it('says that there are none', async () => {
		answers['/v1/expenses'] = [];
		const page = await shown();
		expect(page).toContain('Nothing logged in November 2026.');
		expect(page).not.toContain('All activity');
	});
});

describe('what is left to invest', () => {
	const capacity = {
		symbol: 'VWCE',
		currencyCode: 'EUR',
		surplusAmount: 620,
		surplusUnits: 5.158,
		price: 120.2,
		priceCurrency: 'EUR',
		quoteStale: false,
		disclaimer: 'Equivalent at last price. Not an order. Not financial advice.',
		categories: [{ title: 'Dining', overspendAmount: 30, units: 0.25 }]
	};
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-15T12:00:00Z') });
		answers['/v1/budget/dca-capacity'] = capacity;
		return () => vi.useRealTimers();
	});

	it('is one sentence with the fund, and the units at the last price', async () => {
		const page = await shown();
		expect(page).toContain(
			'€620.00 would go to VWCE this month. Not an order, not financial advice. Equivalent at last price: 5.16 VWCE at €120.20.'
		);
		expect(page).toContain('Dining : €30.00 over plan, 0.25 VWCE not bought');
		expect(page).not.toContain('Not financial advice.');
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain(
			'620,00 € iriam para VWCE este mês. Não é uma ordem nem aconselhamento financeiro. Equivalente ao último preço: 5,16 VWCE a 120,20 €.'
		);
	});

	it('gives no units for a fund priced in another currency, and says when the price is old', async () => {
		answers['/v1/budget/dca-capacity'] = { ...capacity, priceCurrency: 'USD', quoteStale: true };
		const page = await shown();
		expect(page).toContain('Last price: $120.20. The quote may be stale.');
		expect(page).toContain('Dining : €30.00 over plan');
		expect(page).not.toContain('5.16');
		expect(page).not.toContain('not bought');
	});

	it('names the present month when the page shows another one', async () => {
		const page = text(await load(true, '2026-10'));
		expect(page).toContain('€620.00 would go to VWCE in November 2026.');
		state.page.data.locale = 'pt-PT';
		expect(text(await load(true, '2026-10'))).toContain('iriam para VWCE em novembro de 2026.');
	});

	it('names no amount when nothing is left', async () => {
		answers['/v1/budget/dca-capacity'] = { ...capacity, surplusAmount: 0, categories: [] };
		expect(await shown()).toContain("Whatever you don't spend this month can go to VWCE.");
	});

	it('shows a disclaimer that says something else', async () => {
		answers['/v1/budget/dca-capacity'] = { ...capacity, disclaimer: 'Another notice.' };
		expect(await shown()).toContain('Another notice.');
	});

	it('asks for a budget when there is nothing to go by', async () => {
		answers['/v1/budget/dca-capacity'] = FAILS;
		const page = await shown();
		expect(page).toContain('Set up budget');
		expect(page).not.toContain('Change fund');
	});
});

describe('a free and a Pro account', () => {
	beforeEach(() => {
		answers[`/v1/budget/snapshots/${id}/drift`] = {
			snapshotId: id,
			revision: 1,
			currencyCode: 'EUR',
			totalLevel: 'red',
			totalTarget: 100,
			totalActual: 130,
			totalDriftAmount: 30,
			totalDriftPercent: 30,
			lostInvestmentCapital: 30,
			investmentContributionTarget: 0,
			categories: [
				{
					id: 'i1',
					title: 'Dining',
					targetAmount: 100,
					actualAmount: 130,
					driftAmount: 30,
					driftPercent: 30,
					level: 'red',
					allocationKind: 'expense',
					reallocationEligible: true,
					suggestedCut: 30
				}
			]
		};
		answers['/v1/expenses/partner'] = { displayName: 'Partner name' };
	});

	it('offers Pro what it paid for', async () => {
		const page = await shown(true);
		for (const part of ['Bulk edit', 'Budget templates', 'Commit for next month', 'Partner name'])
			expect(page).toContain(part);
		expect(page).not.toContain('Unlock simulator');
	});

	it('shows a free account the same sections, with what Pro adds marked', async () => {
		const page = await shown(false);
		for (const part of [
			'Household partner Pro',
			'Add recurring Pro',
			'Upgrade to Pro to save recurring expense templates',
			'Unlock simulator',
			'Drift alert policy'
		])
			expect(page).toContain(part);
		for (const part of ['Bulk edit', 'Budget templates', 'Commit for next month', 'Partner name'])
			expect(page).not.toContain(part);
	});
});
