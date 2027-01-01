import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	page: { url: new URL('https://norviq.test/expenses'), data: { locale: 'en' } },
	isPro: true
}));
vi.mock('$app/state', () => state);
vi.mock('#lib/server/env.js', () => ({ config: () => ({ backendURL: 'http://api.test' }) }));
vi.mock('#lib/server/app-context.js', () => ({
	loadBillingContext: () => Promise.resolve({ isPro: state.isPro })
}));

import { loadPlannerViewModel } from '#lib/features/money/expenses/planner.server.js';
import { load } from './+page.server.js';
import PillarPage from './+page.svelte';

// The figures of one pillar. Budget is asked about the same month of the same
// backend, and both have to give the same amounts.

const id = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const FAILS = new Response(null, { status: 503 });
const USED_UP = Response.json(
	{ code: 'upgrade_required', feature: 'report_generations', limit: 50, current: 50 },
	{ status: 403 }
);
const snapshot = {
	id,
	monthStart: '2026-11-01',
	currencyCode: 'EUR',
	revision: 1,
	netSalary: 4000,
	targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 }
};
const report = {
	monthStart: '2026-11-01',
	salary: 4000,
	planned: 2050,
	actual: 1450.5,
	pillarPlans: { fundamentals: 1250, fun: 800 },
	pillarActuals: { fundamentals: 1000, fun: 450.5 }
};
/** The same month with a partner who pays half of some of it. */
const shared = {
	...report,
	myPlanned: 1425,
	myActual: 725.25,
	myPillarPlans: { fundamentals: 625, fun: 800 },
	myPillarActuals: { fundamentals: 500, fun: 225.25 }
};
const expense = (over: object) => ({
	id: 'e1',
	title: 'Concert',
	amount: 450.5,
	occurredOn: '2026-11-07',
	pillar: 'fun',
	splitMode: 'personal',
	userSharePercent: 100,
	...over
});

type Answer = (query: URLSearchParams) => unknown;
/** The backend, by path. A snapshot read for one month has "?month" after its path. */
let answers: Record<string, unknown>;
let asked: string[];

beforeEach(() => {
	state.page.data.locale = 'en';
	state.isPro = true;
	asked = [];
	answers = {
		'/v1/budget/snapshots?month': [snapshot],
		'/v1/budget/snapshots': [snapshot],
		'/v1/reports/expenses': [report],
		'/v1/expenses': [expense({})]
	};
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.stubGlobal('fetch', (input: Request | URL, init?: RequestInit) => {
		const { pathname, searchParams } = new URL(new Request(input, init).url);
		const month = pathname === '/v1/budget/snapshots' && searchParams.has('month');
		const path = pathname + (month ? '?month' : '');
		asked.push(path);
		const given = answers[path] ?? null;
		const answer = typeof given === 'function' ? (given as Answer)(searchParams) : given;
		return Promise.resolve(answer instanceof Response ? answer.clone() : Response.json(answer));
	});
});

const event = (path: string, params = {}) =>
	({
		url: new URL(path, 'https://norviq.test'),
		params,
		request: new Request(new URL(path, 'https://norviq.test')),
		locals: { locale: state.page.data.locale, session: { accessToken: 't' } },
		getClientAddress: () => '192.0.2.1'
	}) as never;

async function html(pillar: string, href = `/expenses/categories/${pillar}?month=2026-11`) {
	const data = await load(event(href, { pillar }));
	return (render(PillarPage as never, { props: { data } } as never) as { body: string }).body;
}
/** What a reader sees of the page: its text without the tags. */
const shown = async (pillar = 'fun', href?: string) =>
	(await html(pillar, href))
		.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ');
/** The row of the pillar on Budget. */
async function onBudget(pillar = 'fun') {
	const vm = await loadPlannerViewModel(event('/expenses'), '2026-11', state.isPro);
	return vm.pillars.find((p) => p.key.toLowerCase() === pillar.toLowerCase())!;
}
const DASH = '—';

describe('a pillar has the figures of its row on Budget', () => {
	/** The four amounts and the bar of both pages; gives the row for a look at the amounts. */
	const agree = async (pillar = 'fun') => {
		const row = await onBudget(pillar);
		const left = row.overspent ? `${row.left} over` : row.left || DASH;
		const figures = `Goal ${row.target || DASH} Planned ${row.planned || DASH} Spent ${row.spent || DASH} Left ${left}`;
		expect(await shown(pillar)).toContain(figures.replace(/\s+/g, ' '));
		const bar = /aria-label="(\d+)% of goal spent"/.exec(await html(pillar))?.[1];
		expect(bar).toBe(row.spentShare === null ? undefined : String(row.spentShare));
		return row;
	};

	it('in a month without anything shared', async () => {
		expect(await agree()).toMatchObject({ target: '€800.00', spent: '€450.50', left: '€349.50' });
	});

	it('with a partner, counting only the person’s own share', async () => {
		answers['/v1/reports/expenses'] = [shared];
		answers['/v1/expenses/partner'] = { displayName: 'João' };
		expect(await agree()).toMatchObject({ spent: '€225.25', left: '€574.75', spentShare: 28 });
		expect(await agree('fundamentals')).toMatchObject({ planned: '€625.00', spent: '€500.00' });
	});

	it('when the spending is above the goal', async () => {
		answers['/v1/reports/expenses'] = [
			{ ...report, actual: 1950.5, pillarActuals: { fundamentals: 1000, fun: 950.5 } }
		];
		expect(await agree()).toMatchObject({ overspent: true, left: '€150.50', spentShare: 119 });
		expect(await shown()).toContain('Left €150.50 over');
	});

	it('in millions, without shortening them', async () => {
		answers['/v1/reports/expenses'] = [
			{ ...report, pillarPlans: { fun: 3000000 }, pillarActuals: { fun: 1234567.89 } }
		];
		expect(await agree()).toMatchObject({ planned: '€3,000,000.00', spent: '€1,234,567.89' });
	});

	it('for a pillar of the person’s own, which has no goal and so no bar', async () => {
		answers['/v1/reports/expenses'] = [
			{ ...report, pillarPlans: { kidsAndSchool: 90 }, pillarActuals: { kidsAndSchool: 30 } }
		];
		expect(await agree('kidsAndSchool')).toMatchObject({ target: '', spent: '€30.00', left: '' });
	});

	it('without a budget for the month', async () => {
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		answers['/v1/expenses'] = [
			expense({}),
			expense({ id: 'e2', amount: 100, splitMode: 'shared', userSharePercent: 50 }),
			expense({ id: 'e3', amount: 70, pillar: 'fundamentals' })
		];
		expect(await agree()).toMatchObject({ planned: '', spent: '€500.50' });
	});

	it.each([
		['budget', '/v1/budget/snapshots?month'],
		['report', '/v1/reports/expenses'],
		['list of expenses', '/v1/expenses']
	])('when the %s cannot be loaded', async (_, path) => {
		answers[path] = FAILS;
		expect(await agree()).toMatchObject({ key: 'fun' });
	});
});

it('opens under the name it has on Budget, whose link is in small letters', async () => {
	answers['/v1/reports/expenses'] = [
		{ ...report, pillarPlans: { kidsAndSchool: 90 }, pillarActuals: { kidsAndSchool: 30 } }
	];
	const { detailURL, label } = await onBudget('kidsAndSchool');
	const segment = new URL(detailURL, 'https://norviq.test').pathname.split('/').at(-1)!;
	const page = await shown(segment, detailURL);
	expect(page).toContain(`${label} November 2026`);
	expect(page).toContain('Planned €90.00 Spent €30.00');
});

it('shows a pillar that the month knows nothing about', async () => {
	expect(await shown('pets')).toContain(`Goal ${DASH} Planned €0.00 Spent €0.00 Left ${DASH}`);
});

describe('shared spending', () => {
	const line = 'Your share of shared spending';

	it('is said to be the own share, in one line', async () => {
		answers['/v1/reports/expenses'] = [shared];
		expect(await shown()).toContain(line);
	});

	it('is also said when there is a partner and nothing shared yet, as on Budget', async () => {
		answers['/v1/reports/expenses'] = [
			{
				...report,
				myPlanned: report.planned,
				myActual: report.actual,
				myPillarPlans: report.pillarPlans,
				myPillarActuals: report.pillarActuals
			}
		];
		expect(await shown()).not.toContain(line);
		answers['/v1/expenses/partner'] = { displayName: 'João' };
		expect(await shown()).toContain(line);
	});

	it('counts in full, and without the line, in an answer without shares', async () => {
		answers['/v1/expenses/partner'] = { displayName: 'João' };
		const page = await shown();
		expect(page).toContain('Spent €450.50');
		expect(page).not.toContain(line);
	});

	it('leaves the amount of a single expense as it was paid', async () => {
		answers['/v1/reports/expenses'] = [shared];
		answers['/v1/expenses'] = [expense({ splitMode: 'shared', userSharePercent: 50 })];
		expect(await shown()).toMatch(/Concert Nov 07 €450\.50/);
	});

	it('is said in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		answers['/v1/reports/expenses'] = [shared];
		const page = await shown();
		expect(page).toContain('A sua parte dos gastos partilhados');
		expect(page).toContain('Gasto 225,25 €');
	});
});

describe('what could not be loaded', () => {
	it('is said for the budget, and no currency is guessed', async () => {
		answers['/v1/budget/snapshots?month'] = FAILS;
		const page = await shown();
		expect(page).toContain('Could not load the budget for November 2026.');
		expect(page).toContain('Spent 450.50 —');
		expect(page).not.toMatch(/[$€]/);
	});

	it('is said for the report, and its figures are no zeros', async () => {
		answers['/v1/reports/expenses'] = FAILS;
		const page = await shown();
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).toContain(`Goal €800.00 Planned ${DASH} Spent ${DASH} Left ${DASH}`);
		// The list does not come from the report.
		expect(page).toContain('Concert');
	});

	it('is said for the expenses, which are then not "none yet"', async () => {
		answers['/v1/expenses'] = FAILS;
		const page = await shown();
		expect(page.match(/Could not load the spending of November 2026\./g)).toHaveLength(1);
		expect(page).not.toContain('No expenses in this pillar yet');
		expect(page).toContain('Spent €450.50');
	});

	it('is said once when the same read was to give the figures as well', async () => {
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		answers['/v1/expenses'] = FAILS;
		const page = await shown();
		expect(page.match(/Could not load the spending of November 2026\./g)).toHaveLength(1);
		expect(page).toContain(`Spent ${DASH}`);
		expect(page).not.toMatch(/[$€]/);
	});

	it('is the plan’s limit when the reports of the month are used up', async () => {
		state.isPro = false;
		answers['/v1/reports/expenses'] = USED_UP;
		const page = await shown();
		expect(page).toContain('The free plan’s reports for this month are used up');
		expect(page).toContain('See plans');
		expect(page).toContain(`Spent ${DASH}`);
		expect(page).not.toContain('Could not load');
	});

	it('is a report that still has no row for the month, after one more read', async () => {
		answers['/v1/reports/expenses'] = [];
		const page = await shown();
		expect(asked.filter((path) => path === '/v1/reports/expenses')).toHaveLength(2);
		expect(page).toContain('Could not load the spending of November 2026.');
		expect(page).toContain(`Spent ${DASH}`);
	});

	it('is said in Portuguese', async () => {
		state.page.data.locale = 'pt-PT';
		answers['/v1/budget/snapshots?month'] = FAILS;
		answers['/v1/reports/expenses'] = FAILS;
		const page = await shown();
		expect(page).toContain('Lazer novembro de 2026');
		expect(page).toContain('Não foi possível carregar o orçamento de novembro de 2026.');
		expect(page).toContain('Não foi possível carregar os gastos de novembro de 2026.');
	});
});

it('prints a dash and no currency when there never was a budget', async () => {
	answers['/v1/budget/snapshots?month'] = [];
	answers['/v1/budget/snapshots'] = [];
	answers['/v1/reports/expenses'] = [];
	const page = await shown();
	expect(page).toContain('Spent 450.50 —');
	expect(page).not.toMatch(/[$€]/);
});

it('does not add up a month with more expenses than it may read', async () => {
	answers['/v1/budget/snapshots?month'] = [];
	answers['/v1/reports/expenses'] = [];
	let n = 0;
	answers['/v1/expenses'] = () =>
		Response.json([expense({ id: `m${n++}` })], {
			headers: { 'x-next-cursor': '2026-11-07T00:00:00Z' }
		});
	const page = await shown();
	expect(page).toContain('There are more expenses in November 2026 than this page can add up.');
	expect(page).toContain(`Spent ${DASH}`);
});

describe('the list of a pillar', () => {
	const many = (count: number, over: object = {}) =>
		Array.from({ length: count }, (_, i) =>
			expense({ id: `n${i}`, title: `Ticket ${i}.`, amount: 1, ...over })
		);
	/** As the backend answers: the pillar as it is stored, letter by letter, and a page of 50 unless asked for more. */
	const stored = (rows: ReturnType<typeof expense>[]) => {
		answers['/v1/expenses'] = (query: URLSearchParams) => {
			const pillar = query.get('pillar');
			const cursor = query.get('cursor');
			const found = rows
				.filter((row) => !pillar || (row as { pillar: string }).pillar === pillar)
				.filter((row) => !cursor || `${row.occurredOn}T00:00:00.000Z` < cursor)
				.toSorted((a, b) => b.occurredOn.localeCompare(a.occurredOn));
			const page = found.slice(0, Number(query.get('limit') ?? 50));
			const next = found.length > page.length ? `${page.at(-1)!.occurredOn}T00:00:00.000Z` : '';
			return Response.json(page, { headers: next ? { 'x-next-cursor': next } : {} });
		};
	};
	const NONE = 'No expenses in this pillar yet';
	const CUT = 'This list covers the latest 200 expenses only.';
	const listed = (page: string) => page.match(/Ticket \d+\./g)?.length ?? 0;

	it('finds the ones behind many of other pillars', async () => {
		stored([
			...many(50, { pillar: 'fundamentals', title: 'Rent' }),
			...many(10, { occurredOn: '2026-11-02' }).map((row) => ({ ...row, id: `f${row.id}` }))
		]);
		const page = await shown();
		expect(listed(page)).toBe(10);
		expect(page).not.toContain(NONE);
		expect(page).not.toContain(CUT);
	});

	it('says that it has the latest 200 when there are more', async () => {
		stored(many(201));
		const page = await shown();
		expect(listed(page)).toBe(200);
		expect(page).toContain(CUT);
		stored(many(200));
		expect(await shown()).not.toContain(CUT);
		state.page.data.locale = 'pt-PT';
		stored(many(201));
		expect(await shown()).toContain('Esta lista abrange apenas as 200 despesas mais recentes.');
	});

	it('finds those of a pillar with capitals, whose link is in small letters', async () => {
		answers['/v1/reports/expenses'] = [{ ...report, pillarActuals: { kidsAndSchool: 10 } }];
		stored([...many(210, { title: 'Rent' }), ...many(10, { pillar: 'kidsAndSchool' })]);
		const page = await shown('kidsandschool');
		expect(page).toContain('Spent €10.00');
		expect(listed(page)).toBe(10);
	});

	it('leaves out what is of another pillar when the month does not know this one', async () => {
		stored(many(3));
		const page = await shown('pets');
		expect(listed(page)).toBe(0);
		expect(page).toContain(NONE);
		// Not all of the month was looked through.
		stored(many(201));
		const cut = await shown('pets');
		expect(listed(cut)).toBe(0);
		expect(cut).not.toContain(NONE);
		expect(cut).toContain(CUT);
	});

	it('is not "none yet" beside money that was spent', async () => {
		stored([]);
		const page = await shown();
		expect(page).toContain('Spent €450.50');
		expect(page).not.toContain(NONE);
		expect(page).toContain('Could not load the spending of November 2026.');
	});

	it('leaves the figures as on Budget when they are added up from all of the month', async () => {
		answers['/v1/budget/snapshots?month'] = [];
		answers['/v1/reports/expenses'] = [];
		stored([
			...many(60, { pillar: 'fundamentals', splitMode: 'shared', userSharePercent: 50 }),
			...many(70, { occurredOn: '2026-11-02' }).map((row) => ({ ...row, id: `f${row.id}` }))
		]);
		const row = await onBudget();
		expect(row.spent).toBe('€70.00');
		const page = await shown();
		expect(page).toContain(`Spent ${row.spent}`);
		// Something else of the month is shared, which Budget says as well.
		expect(page).toContain('Your share of shared spending');
		expect(listed(page)).toBe(70);
	});

	it('says that its amounts are in full where the figures are the own share', async () => {
		const [share, full] = ['Your share of shared spending', 'Each expense in full, as paid'];
		const alone = await shown();
		expect(alone).not.toContain(share);
		expect(alone).not.toContain(full);
		answers['/v1/reports/expenses'] = [shared];
		answers['/v1/expenses/partner'] = { displayName: 'João' };
		expect(await shown()).toMatch(
			new RegExp(`Pillar budget ${share} Goal .* Expenses in this pillar ${full} Concert`)
		);
		state.page.data.locale = 'pt-PT';
		expect(await shown()).toContain('Cada despesa por inteiro, como foi paga');
	});
});

it('has the figures and the items of the month asked for only', async () => {
	// A backend that answers for the days in the question, and for all of them without one.
	const within = (day: string, query: URLSearchParams) =>
		day >= (query.get('from') ?? '') && day <= (query.get('to') ?? '9999');
	const reports = [{ ...report, monthStart: '2026-10-01', pillarActuals: { fun: 99 } }, report];
	const gig = expense({ id: 'e0', title: 'October gig', occurredOn: '2026-10-07' });
	answers['/v1/reports/expenses'] = (query: URLSearchParams) =>
		reports.filter((r) => within(r.monthStart, query));
	answers['/v1/expenses'] = (query: URLSearchParams) =>
		[gig, expense({})].filter((e) => within(e.occurredOn, query));
	const november = await shown();
	expect(november).toContain('Spent €450.50');
	expect(november).toContain('Concert');
	expect(november).not.toContain('October gig');
	const october = await shown('fun', '/expenses/categories/fun?month=2026-10');
	expect(october).toContain('Spent €99.00');
	expect(october).toContain('October gig');
	expect(october).not.toContain('Concert');
});

it('reads each thing once, and the report no second time', async () => {
	await shown();
	const free = ['/v1/budget/snapshots?month', '/v1/expenses', '/v1/reports/expenses'];
	expect(asked.toSorted()).toEqual([...free, '/v1/expenses/partner'].toSorted());
	state.isPro = false;
	asked = [];
	await shown();
	expect(asked.toSorted()).toEqual(free);
});
