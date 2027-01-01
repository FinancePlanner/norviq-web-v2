import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	page: { url: new URL('https://norviq.test/expenses'), data: { locale: 'en' } }
}));
vi.mock('$app/state', () => state);
vi.mock('$app/forms', () => ({ enhance: () => ({}) }));
vi.mock('#lib/server/env.js', () => ({ config: () => ({ backendURL: 'http://api.test' }) }));
vi.mock('#lib/server/app-context.js', () => ({
	loadBillingContext: () => Promise.resolve({ isPro: true, features: { smartSuggestions: true } })
}));

import { loadPlannerViewModel } from '#lib/features/money/expenses/planner.server.js';
import { POST as changeCurrency } from './budget-currency/+server.js';
import BudgetPage from './+page.svelte';
import { load as loadBulk } from './bulk/+page.server.js';
import BulkPage from './bulk/+page.svelte';
import { load as loadCategory } from './categories/[pillar]/+page.server.js';
import CategoryPage from './categories/[pillar]/+page.svelte';

// The three pages against a stub backend with one budget, spent over plan on fun.

const id = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
let currency: string;
/** The answer to a snapshot read: a budget, none, or a failure. */
let budget: 'found' | 'none' | 'fails';
let calls: string[];

const snapshot = () => ({
	id,
	monthStart: '2026-11-01',
	currencyCode: currency,
	revision: 1,
	netSalary: 4000,
	targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 },
	alertsEnabled: true,
	alertOnUnbudgeted: false
});

function answer(method: string, path: string): unknown {
	if (method === 'PATCH') return snapshot();
	switch (path) {
		case '/v1/budget/snapshots':
			return budget === 'found' ? [snapshot()] : [];
		case '/v1/reports/expenses':
			return [
				{
					monthStart: '2026-11-01',
					salary: 4000,
					planned: 2050,
					actual: 1950.5,
					pillarPlans: { fundamentals: 1250, fun: 800 },
					pillarActuals: { fundamentals: 1000, fun: 950.5 }
				}
			];
		case '/v1/expenses':
			return [
				{ id: 'e1', title: 'Concert', amount: 950.5, occurredOn: '2026-11-07', pillar: 'fun' }
			];
		case '/v1/budget/items':
			return [
				{
					id: 'i1',
					snapshotId: id,
					title: 'Rent',
					pillar: 'fundamentals',
					plannedAmount: 1250,
					targetType: 'fixed',
					reallocationEligible: false
				}
			];
		case '/v1/expenses/recurring':
			return [{ id: 'r1', title: 'Gym', amount: 30, pillar: 'fun', frequency: 'monthly' }];
		case '/v1/reports/suggestions':
			return {
				suggestions: [
					{ id: 's1', title: 'Spending exceeded plan', message: '', recommendedSavings: 150.5 },
					{ id: 's2', title: 'Nothing to save', message: '', recommendedSavings: 0 }
				]
			};
		case `/v1/budget/snapshots/${id}/drift`:
			return {
				snapshotId: id,
				revision: 1,
				currencyCode: currency,
				totalLevel: 'green',
				totalTarget: 2050,
				totalActual: 1950.5,
				totalDriftAmount: -99.5,
				totalDriftPercent: -4.9,
				lostInvestmentCapital: 0,
				investmentContributionTarget: 0,
				categories: []
			};
		default:
			return null;
	}
}

beforeEach(() => {
	currency = 'EUR';
	budget = 'found';
	calls = [];
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.stubGlobal('fetch', async (input: Request | URL, init?: RequestInit) => {
		const request = new Request(input, init);
		const { pathname } = new URL(request.url);
		calls.push(`${request.method} ${pathname}`);
		if (request.method === 'PATCH')
			({ currencyCode: currency } = await request.json<{ currencyCode: string }>());
		if (budget === 'fails' && pathname === '/v1/budget/snapshots')
			return new Response('down', { status: 503 });
		return Response.json(answer(request.method, pathname));
	});
});

const event = (path: string, params = {}, init?: RequestInit) => {
	const url = new URL(path, 'https://norviq.test');
	return {
		url,
		params,
		request: new Request(url, init),
		locals: { locale: 'en', session: { accessToken: 't' } },
		getClientAddress: () => '192.0.2.1'
	};
};
/** The text a page shows, without its tags. */
const text = (component: unknown, data: unknown) =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PageProps carries route types the test does not build
	render(component as any, { props: { data, form: null } })
		.body.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ');

async function budgetPage() {
	const vm = await loadPlannerViewModel(event('/expenses') as never, '2026-11', true);
	return text(BudgetPage, { vm, features: {}, taxTeaser: new Promise(() => {}) });
}
async function categoryPage() {
	const data = await loadCategory(
		event('/expenses/categories/fun?month=2026-11', { pillar: 'fun' }) as never
	);
	return text(CategoryPage, data);
}
const bulk = () => loadBulk(event('/expenses/bulk?month=2026-11') as never);

/** What each page shows for a budget with this sign. */
const planner = (sign: string) => [
	`Spent this month ${sign}1,950.50`,
	`${sign}1,950.50 of ${sign}2,050.00 planned`,
	`${sign}4,000.00`,
	`Goal ${sign}800.00 Planned ${sign}800.00 Actual ${sign}950.50 Left −${sign}150.50`,
	// The drift panel shows amounts without a minus sign; the percentage has it.
	`${sign}99.50 (-4.9%)`,
	`Rent Fundamentals ${sign}1,250.00`,
	`−${sign}950.50`,
	`${sign}30.00`,
	`Potential savings: ${sign}150.50`
];
const category = (sign: string) => [
	`Planned ${sign}800.00`,
	`Spent ${sign}950.50`,
	`Remaining ${sign}0.00`,
	`${sign}950.50 Edit Delete`
];

describe('amounts are in the currency of the month’s budget', () => {
	for (const [code, sign, other] of [
		['EUR', '€', '$'],
		['USD', '$', '€']
	]) {
		it(`${code} on /expenses, also below zero`, async () => {
			currency = code;
			const shown = await budgetPage();
			for (const part of planner(sign)) expect(shown).toContain(part);
			expect(shown).not.toContain(other);
			// Nothing to save: no line for it.
			expect(shown.match(/Potential savings/g)).toHaveLength(1);
		});

		it(`${code} on /expenses/categories/[pillar]`, async () => {
			currency = code;
			const shown = await categoryPage();
			for (const part of category(sign)) expect(shown).toContain(part);
			expect(shown).not.toContain(other);
		});

		it(`${code} on /expenses/bulk`, async () => {
			currency = code;
			const data = await bulk();
			expect(data).toMatchObject({
				planItems: [{ planned: `${sign}1,250.00`, plannedValue: 1250 }]
			});
			// The page has the amounts in number fields only, without a sign.
			expect(text(BulkPage, data)).not.toMatch(/[$€]/);
		});
	}

	// /expenses prints no currency it does not know: see figures.test.ts.
	it('the pillar and bulk pages stay in $ without a budget, and when it cannot be read', async () => {
		for (budget of ['none', 'fails'] as const) {
			expect(await budgetPage()).not.toContain('$');
			expect(await categoryPage()).toContain('Spent $950.50');
			expect(await bulk()).toMatchObject({ planItems: [{ planned: '$1,250.00' }] });
		}
	});

	it('reads the budget once per page', async () => {
		for (const open of [budgetPage, categoryPage, bulk]) {
			calls = [];
			await open();
			expect(calls.filter((call) => call === 'GET /v1/budget/snapshots')).toHaveLength(1);
		}
	});

	it('/expenses shows € after Yes to "Is your budget in EUR?"', async () => {
		currency = 'USD';
		expect(await budgetPage()).toContain('Spent this month $1,950.50');
		const yes = await changeCurrency(
			event(
				'/expenses/budget-currency',
				{},
				{
					method: 'POST',
					body: JSON.stringify({ month: '2026-11', currency: 'EUR' })
				}
			) as never
		);
		expect(yes.status).toBe(204);
		const shown = await budgetPage();
		expect(shown).toContain('Spent this month €1,950.50');
		expect(shown).not.toContain('$');
	});
});

it('links each expense of a pillar to its edit form, with its day and the way back', async () => {
	const data = await loadCategory(
		event('/expenses/categories/fun?month=2026-11', { pillar: 'fun' }) as never
	);
	const { body } = render(CategoryPage as never, { props: { data, form: null } } as never) as {
		body: string;
	};
	expect(body.replaceAll('&amp;', '&')).toContain(
		'href="/expenses/e1/edit?on=2026-11-07&month=2026-11&pillar=fun"'
	);
});
