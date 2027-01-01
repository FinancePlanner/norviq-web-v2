import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	page: { url: new URL('https://norviq.test/expenses'), data: { locale: 'en' } }
}));
vi.mock('$app/state', () => state);
vi.mock('$app/forms', () => ({ enhance: () => ({}) }));
vi.mock('#lib/server/env.js', () => ({ config: () => ({ backendURL: 'http://api.test' }) }));

import {
	loadPlannerViewModel,
	loadTaxTeaser
} from '#lib/features/money/expenses/planner.server.js';
import type { PlannerViewModel } from '#lib/features/money/expenses/vm.js';
import { actions } from './+page.server.js';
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

/** Has the limit of a plan as its body. */
const refused = (feature: string, limit?: number) =>
	Response.json(
		{
			success: false,
			code: 'upgrade_required',
			error: 'Upgrade required.',
			feature,
			plan: 'free',
			requiredPlan: 'pro',
			limit,
			current: limit
		},
		{ status: 403 }
	);
const USED_UP = refused('report_generations', 50);
/** A backend's answer to the drift of the month, with nothing over plan. */
const onPlan = {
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
	categories: []
};

/** The backend, by path. A snapshot read for one month has "?month" after its path. */
let answers: Record<string, unknown>;
/** The paths asked for, in the order of the requests. */
let asked: string[];
/** What a function in `answers` gives depends on the query, and on what was asked before. */
type Answer = (query: URLSearchParams) => unknown;

beforeEach(() => {
	state.page.data.locale = 'en';
	asked = [];
	answers = {
		'/v1/budget/snapshots?month': [snapshot],
		'/v1/budget/snapshots': [snapshot],
		'/v1/reports/expenses': [report],
		'/v1/expenses': [expense({})],
		'/v1/budget/items': [planItem({})],
		'/v1/reports/suggestions': { suggestions: [] },
		[`/v1/budget/snapshots/${id}/drift`]: onPlan
	};
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.stubGlobal('fetch', async (input: Request | URL, init?: RequestInit) => {
		const { pathname, searchParams } = new URL(new Request(input, init).url);
		const month = pathname === '/v1/budget/snapshots' && searchParams.has('month');
		const path = pathname + (month ? '?month' : '');
		asked.push(path);
		const given = answers[path] ?? null;
		const answer = typeof given === 'function' ? await (given as Answer)(searchParams) : given;
		return answer instanceof Response ? answer.clone() : Response.json(answer);
	});
});

const event = (init?: RequestInit) =>
	({
		url: new URL('https://norviq.test/expenses'),
		request: new Request('https://norviq.test/expenses', init),
		locals: { locale: state.page.data.locale, session: { accessToken: 't' } },
		getClientAddress: () => '192.0.2.1'
	}) as never;
const load = (isPro = true, month = '2026-11') => loadPlannerViewModel(event(), month, isPro);

const html = (vm: PlannerViewModel) =>
	render(
		BudgetPage as never,
		{
			props: { data: { vm, features: {}, taxTeaser: new Promise(() => {}) }, form: null }
		} as never
	) as { body: string };
/** The text the page shows, without its tags. */
function text(vm: PlannerViewModel): string {
	return html(vm)
		.body.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ');
}
const shown = async (isPro?: boolean) => text(await load(isPro));

describe('the requests of one page', () => {
	const always = [
		'/v1/budget/dca-capacity',
		'/v1/budget/discipline',
		'/v1/budget/items',
		'/v1/budget/snapshots?month',
		`/v1/budget/snapshots/${id}/drift`,
		'/v1/expenses',
		'/v1/expenses/categories',
		'/v1/reports/expenses',
		'/v1/reports/suggestions'
	];
	const pro = [
		'/v1/budget/reallocations',
		'/v1/budget/templates',
		'/v1/expenses/partner',
		'/v1/expenses/recurring',
		'/v1/financial-goals',
		'/v1/portfolio/lists'
	];

	it('asks for each part of a month with a budget once', async () => {
		await load();
		expect(asked.toSorted()).toEqual([...always, ...pro].toSorted());
		asked = [];
		await load(false);
		expect(asked.toSorted()).toEqual(always.toSorted());
	});
});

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
		expect(page).toContain('Spent this month —');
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

describe('the first visit of a new month', () => {
	// The snapshot read copies last month's budget. What is asked at the same
	// moment answers from before the copy; `copied` is what there is after it.
	let copied: boolean;
	const late = (after: unknown, before: unknown = []) => {
		let asks = 0;
		return () => (asks++ > 0 && copied ? after : before);
	};
	beforeEach(() => {
		copied = false;
		answers['/v1/budget/snapshots?month'] = async () => {
			// There is a plan when this has answered, not when it was asked for.
			await new Promise((resolve) => {
				setTimeout(resolve, 5);
			});
			copied = true;
			return [snapshot];
		};
		answers['/v1/reports/expenses'] = late([report]);
		answers['/v1/budget/items'] = late([planItem({})], [planItem({ snapshotId: otherID })]);
	});
	const times = (path: string) => asked.filter((p) => p === path).length;

	it('reads the report and the plan once more, and shows the plan', async () => {
		const page = await shown();
		expect(page).toContain('of €2,050.00 planned');
		expect(page).toContain('Rent Fundamentals €1,250.00');
		for (const wrong of ['Nothing planned yet', 'No plan items yet', 'Could not load'])
			expect(page).not.toContain(wrong);
		expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([2, 2]);
		// The suggestions count as a report as well.
		expect(times('/v1/reports/suggestions')).toBe(1);
	});

	it('does not say that nothing is planned when the second answers are no better', async () => {
		answers['/v1/reports/expenses'] = [];
		answers['/v1/budget/items'] = [];
		const page = await shown();
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).toContain('Could not load plan items.');
		for (const wrong of ['Nothing planned yet', 'No plan items yet', '€950.50 of'])
			expect(page).not.toContain(wrong);
		expect(page).toContain('Spent this month —');
		expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([2, 2]);
	});

	it('lists the plan when only the report stays behind', async () => {
		answers['/v1/reports/expenses'] = [];
		const page = await shown();
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).toContain('Rent Fundamentals €1,250.00');
	});

	it('says that the reports are used up when the second one is refused', async () => {
		answers['/v1/reports/expenses'] = late(USED_UP);
		const page = await shown(false);
		expect(page).toContain('reports for this month are used up');
		expect(page).not.toContain('Nothing planned yet');
	});

	it.each([
		['fails', FAILS],
		['is refused', USED_UP]
	])('does not ask again for a report that %s', async (_, answer) => {
		answers['/v1/reports/expenses'] = answer;
		await load();
		expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([1, 1]);
	});

	describe('when only the plan items come from before the copy', () => {
		const drift = `/v1/budget/snapshots/${id}/drift`;
		const planned = {
			id: 'i1',
			title: 'Rent',
			targetAmount: 1250,
			actualAmount: 1000,
			driftAmount: -250,
			driftPercent: -20,
			level: 'green',
			allocationKind: 'expense',
			reallocationEligible: false
		};
		beforeEach(() => {
			answers['/v1/reports/expenses'] = [report];
			answers[drift] = { ...onPlan, categories: [planned] };
		});

		it('reads them once more, and no report', async () => {
			const page = await shown();
			expect(page).toContain('of €2,050.00 planned');
			expect(page).toContain('Rent Fundamentals €1,250.00');
			expect(page).not.toContain('No plan items yet');
			expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([1, 2]);
		});

		it.each([
			['fails', FAILS],
			['is refused', USED_UP]
		])('goes by the drift when the report %s', async (_, answer) => {
			answers['/v1/reports/expenses'] = answer;
			const page = await shown();
			expect(page).toContain('Rent Fundamentals €1,250.00');
			expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([1, 2]);
		});

		it.each([
			['the report', [report]],
			['the drift', FAILS]
		])('says that they could not be loaded when %s still tells of a plan', async (_, answer) => {
			answers['/v1/reports/expenses'] = answer;
			answers['/v1/budget/items'] = [planItem({ snapshotId: otherID })];
			const page = await shown();
			expect(page).toContain('Could not load plan items.');
			expect(page).not.toContain('No plan items yet');
			expect(times('/v1/budget/items')).toBe(2);
		});

		it.each([
			['the report', [{ ...report, planned: 0, pillarPlans: {} }]],
			['the drift', FAILS]
		])('reads the empty plan of a month once, by %s', async (_, answer) => {
			answers['/v1/reports/expenses'] = answer;
			answers['/v1/budget/items'] = [planItem({ snapshotId: otherID })];
			answers[drift] = {
				...onPlan,
				categories: [{ ...planned, id: 'unbudgeted-title:rent', targetAmount: 0, driftAmount: 9 }]
			};
			expect(await shown()).toContain('No plan items yet');
			expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([1, 1]);
		});

		it('does not read them again when the budget could not be read', async () => {
			answers['/v1/budget/snapshots?month'] = FAILS;
			expect(await shown()).toContain('Could not load plan items.');
			expect(times('/v1/budget/items')).toBe(1);
		});

		it('does not read items again that failed', async () => {
			answers['/v1/budget/items'] = FAILS;
			expect(await shown()).toContain('Could not load plan items.');
			expect(times('/v1/budget/items')).toBe(1);
		});
	});

	it('does not ask again in a month without a budget', async () => {
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		await load();
		expect([times('/v1/reports/expenses'), times('/v1/budget/items')]).toEqual([1, 1]);
	});
});

describe('the sum of a month without a report', () => {
	// Expenses of 1.00, as many on each day; the backend's pages cut through a day.
	let perDay: number;
	let days: string[];
	const firstDays = (n: number) =>
		Array.from({ length: n }, (_, i) => `2026-11-${String(n - i).padStart(2, '0')}`);
	/** As the backend does it: newest first, a page, and then only days before the last one of it. */
	const list = (query: URLSearchParams) => {
		const limit = Number(query.get('limit') ?? 50);
		const before = query.get('cursor') ?? '9999';
		const rows = days
			.flatMap((day) =>
				Array.from({ length: perDay }, (_, i) =>
					expense({ id: `${day} ${i}`, amount: 1, occurredOn: day })
				)
			)
			.filter((row) => `${row.occurredOn}T00:00:00.000Z` < before);
		const page = rows.slice(0, limit);
		const more = rows.length > limit;
		return Response.json(
			page,
			more ? { headers: { 'x-next-cursor': `${page.at(-1)!.occurredOn}T00:00:00.000Z` } } : {}
		);
	};
	const lists = () => asked.filter((p) => p === '/v1/expenses').length;

	beforeEach(() => {
		perDay = 90;
		days = firstDays(3);
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		answers['/v1/expenses'] = list;
	});

	it('counts all expenses, those of a day that two pages share once', async () => {
		const vm = await load();
		expect(vm.spentTotal).toBe('€270.00');
		expect(vm.pillars.find((p) => p.key === 'fun')?.spent).toBe('€270.00');
		expect(vm.activity).toHaveLength(12);
		expect(lists()).toBe(3);
	});

	it('sends a cursor that is no date back unchanged, and gets past a full day', async () => {
		perDay = 260;
		const sent: string[] = [];
		answers['/v1/expenses'] = (query: URLSearchParams) => {
			const cursor = query.get('cursor');
			if (cursor) sent.push(cursor);
			const from = Number(cursor?.replace('after-', '') ?? 0);
			const to = from + Number(query.get('limit') ?? 50);
			const rows = Array.from({ length: perDay }, (_, i) =>
				expense({ id: `e${i}`, amount: 1, occurredOn: '2026-11-03' })
			);
			return Response.json(
				rows.slice(from, to),
				to < perDay ? { headers: { 'x-next-cursor': `after-${to}` } } : {}
			);
		};
		expect((await load()).spentTotal).toBe('€260.00');
		expect(sent).toEqual(['after-50', 'after-250']);
	});

	it('asks once when the first page has them all', async () => {
		perDay = 10;
		expect((await load()).spentTotal).toBe('€30.00');
		expect(lists()).toBe(1);
	});

	it.each([
		['a month with too many', 30, 60, 5],
		// Asking on would bring the same page again.
		['a day that fills more than a page', 3, 260, 3]
	])('gives no sum for %s, and says why', async (_, n, each, requests) => {
		days = firstDays(n);
		perDay = each;
		const page = await shown();
		expect(page).toContain('Spent this month —');
		expect(page).toContain('There are more expenses in November 2026 than this page can add up.');
		expect(page).not.toContain('Could not load');
		expect(page).not.toMatch(/€\d+\.00 spent/);
		expect(lists()).toBe(requests);
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain(
			'Há mais despesas em novembro de 2026 do que esta página consegue somar.'
		);
	});

	it('gives no sum when a later page fails', async () => {
		answers['/v1/expenses'] = (query: URLSearchParams) =>
			query.has('cursor') ? FAILS : list(query);
		const page = await shown();
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).toContain('Spent this month —');
		// The latest ones are there all the same.
		expect(page).toContain('The latest 12 of the month');
	});

	it('does not read on in a month that has a report', async () => {
		answers['/v1/budget/snapshots?month'] = [snapshot];
		answers['/v1/reports/expenses'] = [report];
		expect((await load()).spentTotal).toBe('€1,950.50');
		expect(lists()).toBe(1);
	});
});

describe('the reports of the free plan are used up', () => {
	const line =
		'The free plan’s reports for this month are used up, and what comes from them is missing here. They start again on the 1st of February 2027. See plans';
	beforeEach(() => {
		// Where the person lives it is still January; the backend counts in UTC.
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-31T23:30:00Z') });
		answers['/v1/reports/expenses'] = USED_UP;
		answers['/v1/reports/suggestions'] = USED_UP;
		return () => vi.useRealTimers();
	});

	it('says so once, and when they start again, whichever month is shown', async () => {
		const page = await shown(false);
		expect(page.split(line)).toHaveLength(2);
		expect(page.match(/used up|1st of/g)).toHaveLength(2);
	});

	it('is no failure, no empty plan and no lack of expenses', async () => {
		const page = await shown(false);
		for (const wrong of [
			'Could not load',
			'Nothing planned yet',
			'Suggestions appear once you record expenses'
		])
			expect(page).not.toContain(wrong);
		expect(page).toContain('Spent this month —');
		expect(page).toContain('Suggestions There are none without a report.');
	});

	it('links to the plans', async () => {
		const { body } = html(await load(false));
		expect(body).toMatch(/<a href="\/settings\/subscription"[^>]*>See plans<\/a>/);
		expect(body).not.toContain('role="alert"');
	});

	it('says it when only the suggestions are refused, and keeps the figures', async () => {
		answers['/v1/reports/expenses'] = [report];
		const page = await shown(false);
		expect(page).toContain(line);
		expect(page).toContain('€1,950.50');
	});

	it('says it in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		const page = await shown(false);
		expect(page).toContain(
			'Os relatórios do plano gratuito deste mês esgotaram-se e falta aqui o que depende deles. Recomeçam no dia 1 de fevereiro de 2027. Ver planos'
		);
		expect(page).toContain('Sem um relatório não há sugestões.');
	});

	it.each([
		['a plan without any reports', refused('report_generations')],
		['another feature of a plan', refused('reports')],
		['a feature with a limit of its own', refused('csv_imports', 1)],
		['a missing right', Response.json({ error: true, reason: 'scope' }, { status: 403 })]
	])('takes a 403 for %s as a failure', async (_, answer) => {
		answers['/v1/reports/expenses'] = answer;
		answers['/v1/reports/suggestions'] = answer;
		const page = await shown(false);
		expect(page).not.toContain('used up');
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).toContain('Could not load suggestions.');
	});
});

describe('a part that could not be loaded', () => {
	it.each([
		[
			'/v1/expenses/categories',
			'Could not load the categories.',
			'No categories yet',
			'Não foi possível carregar as categorias.'
		],
		[
			'/v1/expenses/recurring',
			'Could not load the recurring templates.',
			'No recurring templates yet',
			'Não foi possível carregar os modelos recorrentes.'
		]
	])('%s is not an empty one', async (path, failed, none, portuguese) => {
		expect(await shown()).toContain(none);
		answers[path] = FAILS;
		const page = await shown();
		expect(page).toContain(failed);
		expect(page).not.toContain(none);
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain(portuguese);
	});

	describe('the drift', () => {
		beforeEach(() => {
			answers[`/v1/budget/snapshots/${id}/drift`] = FAILS;
		});

		it('leaves a line in the place of the surplus', async () => {
			expect(await shown()).toContain('Monthly surplus Could not load the monthly surplus.');
			state.page.data.locale = 'pt-PT';
			expect(await shown()).toContain('Não foi possível carregar o excedente mensal.');
		});

		it('leaves what does not come from it', async () => {
			const page = await shown();
			for (const part of ['Alerts', 'Budget settings', 'Drift alert policy', 'Bulk edit'])
				expect(page).toContain(part);
			const { body } = html(await load());
			expect(body.match(new RegExp(`name="snapshot_id" value="${id}"`, 'g'))).toHaveLength(2);
		});
	});

	it('is not the surplus of a month without a budget', async () => {
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		expect(await shown()).not.toContain('Monthly surplus');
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
		// The salary is no plan, and the spending is not measured against it.
		expect(page).not.toContain('of €4,000.00 planned');
		expect(page).not.toContain('Planned €4,000.00');
		expect(page).not.toContain('49% used');
		expect(page).toContain('95% used');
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
			...onPlan,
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
		expect(html(vm).body.match(/class="[^"]*budget-status-red/g)).toHaveLength(1);
	});

	it('says it in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Gastos sem orçamento Fora do plano 50,00 €');
	});

	it('does not say it of a plan item with a target of nothing', async () => {
		answers[`/v1/budget/snapshots/${id}/drift`] = {
			...onPlan,
			categories: [row({ ...unplanned, id: 'i2', title: 'Gifts' })]
		};
		expect(await shown()).toContain('Gifts Over threshold €50.00 €0.00 €50.00 ');
		expect(await shown()).not.toMatch(/Not in plan|Unbudgeted/);
	});

	it('goes by the target when the answer has no id', async () => {
		answers[`/v1/budget/snapshots/${id}/drift`] = {
			...onPlan,
			categories: [row({ ...unplanned, id: undefined, title: 'Gifts' })]
		};
		expect(await shown()).toContain('Gifts Not in plan €50.00 — €50.00');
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
		answers[`/v1/budget/snapshots/${id}/drift`] = {
			...onPlan,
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
					reallocationEligible: false
				}
			]
		};
		return () => vi.useRealTimers();
	});

	it('is one sentence with the fund, and the units at the last price', async () => {
		const page = await shown();
		expect(page).toContain(
			'€620.00 would go to VWCE this month. Not an order, not financial advice. That is what you have not spent of this month’s spending targets. Equivalent at last price: 5.16 VWCE at €120.20.'
		);
		expect(page).toContain('Dining : €30.00 over plan, 0.25 VWCE not bought');
		expect(page).not.toContain('Not financial advice.');
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain(
			'620,00 € iriam para VWCE este mês. Não é uma ordem nem aconselhamento financeiro. É o que ainda não gastou das metas de gastos deste mês. Equivalente ao último preço: 5,16 VWCE a 120,20 €.'
		);
	});

	describe('what went over', () => {
		const spent = (title: string, overspendAmount: number, units?: number) => ({
			title,
			overspendAmount,
			units
		});
		const drift = (rowID: string, title: string, driftAmount: number) => ({
			id: rowID,
			title,
			targetAmount: 0,
			actualAmount: driftAmount,
			driftAmount,
			driftPercent: null,
			level: 'red',
			allocationKind: 'expense',
			reallocationEligible: false
		});
		beforeEach(() => {
			answers['/v1/budget/dca-capacity'] = {
				...capacity,
				categories: [
					spent('Electricity', 71.9, 0.6),
					spent('Unbudgeted spending', 40),
					spent('Gifts', 20),
					spent('Gifts', 15)
				]
			};
			answers[`/v1/budget/snapshots/${id}/drift`] = {
				...onPlan,
				categories: [
					drift('unbudgeted-title:electricity', 'Electricity', 71.9),
					drift('unbudgeted-category:c1', 'Unbudgeted spending', 40),
					drift('i2', 'Gifts', 20),
					drift('unbudgeted-title:gifts', 'Gifts', 15)
				]
			};
		});

		it('is not in the plan when there is no plan item for it', async () => {
			const page = await shown();
			for (const part of [
				'Electricity : €71.90 not in plan, 0.6 VWCE not bought',
				'Unbudgeted spending : €40.00 not in plan',
				'Gifts : €20.00 over plan',
				'Gifts : €15.00 not in plan'
			])
				expect(page).toContain(part);
			expect(page).not.toContain('€71.90 over plan');
			state.page.data.locale = 'pt-PT';
			const portuguese = await shown();
			for (const part of [
				'Electricity : 71,90 € fora do plano, 0,6 VWCE por comprar',
				'Gastos sem orçamento : 40,00 € fora do plano',
				'Gifts : 20,00 € acima do plano'
			])
				expect(portuguese).toContain(part);
		});

		const path = `/v1/budget/snapshots/${id}/drift`;
		const rows = () => (answers[path] as { categories: object[] }).categories;

		it('goes by the place of a row, which two of one name and amount do not share', async () => {
			answers['/v1/budget/dca-capacity'] = {
				...capacity,
				categories: [spent('Unbudgeted spending', 40), spent('Unbudgeted spending', 40)]
			};
			answers[path] = {
				...onPlan,
				categories: [
					// The backend leaves these two out of the rows.
					{ ...drift('i8', 'Fund', 90), allocationKind: 'investmentContribution' },
					drift('i9', 'Under plan', -5),
					drift('i2', 'Unbudgeted spending', 40),
					drift('unbudgeted-category:c1', 'Unbudgeted spending', 40)
				]
			};
			expect(await shown()).toContain(
				'Unbudgeted spending : €40.00 over plan Unbudgeted spending : €40.00 not in plan'
			);
		});

		it('says only what holds for both when the two answers do not agree', async () => {
			// An expense was added between them.
			answers[path] = { ...onPlan, categories: [drift('i7', 'New', 99), ...rows()] };
			const page = await shown();
			expect(page).toContain('Electricity : €71.90 more than planned');
			expect(page).not.toMatch(/not in plan,|€\d+\.\d+ over plan/);
		});

		it('says only what holds for both when the plan of that month is not known', async () => {
			// October is shown, and the answer is about November.
			const page = text(await load(true, '2026-10'));
			expect(page).toContain('Electricity : €71.90 more than planned, 0.6 VWCE not bought');
			expect(page).toContain('Unbudgeted spending : €40.00 more than planned');
			expect(page).toContain('Gifts : €20.00 more than planned');
			state.page.data.locale = 'pt-PT';
			expect(text(await load(true, '2026-10'))).toContain(
				'Gifts : 20,00 € a mais do que o planeado'
			);
		});
	});

	describe('says what its amount is', () => {
		const target = 'That is this month’s investment target, less what went over plan.';
		const rest = 'That is what you have not spent of this month’s spending targets.';
		const either =
			'That comes from the month’s investment target or, without one, from its spending targets.';
		const invests = { ...onPlan, investmentContributionTarget: 620 };
		const drift = `/v1/budget/snapshots/${id}/drift`;

		it('the investment target, when there is one', async () => {
			answers[drift] = invests;
			const page = await shown();
			expect(page).toContain(target);
			expect(page).not.toContain(rest);
			state.page.data.locale = 'pt-PT';
			expect(await shown()).toContain(
				'É a meta de investimento deste mês, menos o que passou do plano.'
			);
		});

		it('the rest of the spending targets, when there is none', async () => {
			const page = await shown();
			expect(page).toContain(rest);
			expect(page).not.toContain(target);
			state.page.data.locale = 'pt-PT';
			expect(await shown()).toContain('É o que ainda não gastou das metas de gastos deste mês.');
		});

		it('one of the two, when the plan of that month is not known', async () => {
			answers[drift] = invests;
			expect(text(await load(true, '2026-10'))).toContain(either);
			answers[drift] = FAILS;
			expect(await shown()).toContain(either);
			state.page.data.locale = 'pt-PT';
			expect(await shown()).toContain(
				'Vem da meta de investimento do mês ou, se não houver, das metas de gastos.'
			);
		});

		it('nothing, without an amount', async () => {
			answers[drift] = invests;
			answers['/v1/budget/dca-capacity'] = { ...capacity, surplusAmount: 0 };
			expect(await shown()).not.toMatch(/That is|That comes from/);
		});

		it('the rest of the spending targets, when only the drift answered', async () => {
			answers[drift] = invests;
			answers['/v1/budget/dca-capacity'] = FAILS;
			const page = await shown();
			expect(page).toContain('+€99.50 leftover');
			expect(page).toContain(rest);
		});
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

	describe('without an answer', () => {
		beforeEach(() => {
			answers['/v1/budget/dca-capacity'] = FAILS;
			answers[`/v1/budget/snapshots/${id}/drift`] = FAILS;
		});

		it('asks for a budget when the month has none', async () => {
			answers['/v1/budget/snapshots?month'] = [];
			const page = await shown();
			expect(page).toContain('Set up budget');
			expect(page).not.toContain('Change fund');
		});

		it('does not ask for the budget that the month has', async () => {
			const page = await shown();
			expect(page).not.toContain('Set up budget');
			expect(page).not.toContain('Set salary and pillar targets');
			expect(page).toContain('Invest what is left Could not load this estimate.');
			state.page.data.locale = 'pt-PT';
			expect(await shown()).toContain('Não foi possível carregar esta estimativa.');
		});

		it('does not ask for one when it is not known whether there is one', async () => {
			answers['/v1/budget/snapshots?month'] = FAILS;
			const page = await shown();
			expect(page).not.toContain('Set up budget');
			expect(page).toContain('Invest what is left Could not load this estimate.');
		});
	});
});

it('says that the monthly surplus leaves out what is invested', async () => {
	expect(await shown()).toContain(
		'Monthly surplus Spending against your targets, without what you plan to invest.'
	);
	state.page.data.locale = 'pt-PT';
	expect(await shown()).toContain('Gastos face às suas metas, sem o que planeia investir.');
});

describe('another fund', () => {
	const choose = (symbol: string) => {
		const body = new FormData();
		body.set('symbol', symbol);
		return actions.dcaTicker(event({ method: 'POST', body }));
	};

	it('is set when the backend takes it', async () => {
		answers['/v1/budget/dca-capacity'] = { symbol: 'IWDA' };
		expect(await choose('IWDA')).toEqual({ ok: true });
	});

	it.each([
		['a ticker the backend does not take', 'NOT A TICKER', 400],
		['an empty field', '', 400]
	])('is not set by %s', async (_, symbol, status) => {
		answers['/v1/budget/dca-capacity'] = Response.json(
			{ error: true, reason: 'Choose a ticker like VWCE or IWDA.' },
			{ status: 400 }
		);
		expect(await choose(symbol)).toMatchObject({
			status,
			data: { fundError: 'Choose a ticker like VWCE or IWDA.' }
		});
	});

	it('is not set by a backend that fails', async () => {
		answers['/v1/budget/dca-capacity'] = FAILS;
		expect(await choose('IWDA')).toMatchObject({
			status: 502,
			data: { fundError: 'Could not change the fund. Try again.' }
		});
	});
});

it('prints the tax estimate as the other amounts', async () => {
	const money = (amount: number, currency = 'EUR') => ({ amount, currency });
	answers['/v1/tax/dashboard'] = {
		profileComplete: true,
		taxDrag: { projectedYearEndTax: money(1234.5) },
		summary: { embeddedUnrealizedLiability: money(1), estimatedNetBenefit: money(-20) },
		opportunities: []
	};
	expect(await loadTaxTeaser(event(), null, null)).toMatchObject({
		estimatedDrag: '€1,234.50',
		netBenefit: '−€20.00'
	});
	state.page.data.locale = 'pt-PT';
	expect(await loadTaxTeaser(event(), null, null)).toMatchObject({
		estimatedDrag: '1234,50\u00a0€'
	});
	answers['/v1/tax/dashboard'] = {
		profileComplete: true,
		summary: { embeddedUnrealizedLiability: money(0, ''), estimatedNetBenefit: money(0, '') }
	};
	expect(await loadTaxTeaser(event(), null, null)).toMatchObject({
		estimatedDrag: '',
		netBenefit: ''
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
