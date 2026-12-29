import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
vi.mock('#lib/server/env.js', () => ({ config: () => ({ backendURL: 'http://api.test' }) }));

import { ExpenseFields } from '#lib/features/money/expenses/expense-fields.svelte.js';
import { loadRecordExpenseFormVM } from '#lib/features/money/expenses/forms.server.js';
import type { MonthBudget } from '#lib/features/money/expenses/types.js';
import { answerBudgetQuestion, fillFromReceipt } from '#lib/features/money/receipt-fill.js';
import { GET } from '../../dashboard/quick-expense/+server.js';
import { POST } from './+server.js';

// A receipt scanned in December 2026, a month without a budget, against a stub
// backend. It would create that month in the currency of the latest budget.

interface Budget {
	id: string;
	monthStart: string;
	currencyCode: string;
	netSalary: number;
	targetShares: Record<string, number>;
}
const budget = (month: string, currencyCode: string): Budget => ({
	id: `budget-${month}`,
	monthStart: `${month}-01`,
	currencyCode,
	netSalary: 2000,
	targetShares: { fundamentals: 0.6, futureYou: 0.4 }
});

let budgets: Budget[];
/** Fails the request for all budgets, not the one for the month. */
let listFails: boolean;
/** The budget requests, without the host. */
let calls: string[];
let patches: unknown[];

const lookups = ['/v1/budget/snapshots?year=2026&month=12', '/v1/budget/snapshots'];

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') });
	budgets = [];
	listFails = false;
	calls = [];
	patches = [];
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.stubGlobal('fetch', async (input: Request | URL, init?: RequestInit) => {
		const request = new Request(input, init);
		const { pathname, search, searchParams } = new URL(request.url);
		if (request.method === 'PATCH') {
			const body = await request.json<Partial<Budget>>();
			patches.push([pathname, body]);
			const id = pathname.split('/').at(-1);
			budgets = budgets.map((b) => (b.id === id ? { ...b, ...body } : b));
			return Response.json({});
		}
		if (pathname !== '/v1/budget/snapshots') return Response.json([]);
		calls.push(pathname + search);
		if (listFails && !search) return new Response('down', { status: 503 });
		const month = search && `${searchParams.get('year')}-${searchParams.get('month')}`;
		return Response.json(budgets.filter((b) => b.monthStart.startsWith(month)));
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const event = (init?: RequestInit) =>
	({
		request: new Request('http://norviq.test/', init),
		locals: { locale: 'en', session: { accessToken: 't' } },
		getClientAddress: () => '192.0.2.1'
	}) as never;

const quickAdd = async () => (await GET(event())).json<MonthBudget | null>();
const recordSpend = async () => (await loadRecordExpenseFormVM(event(), '2026-12', '')).budget;

const change = (body: unknown) => POST(event({ method: 'POST', body: JSON.stringify(body) }));

describe.each([
	['Quick Add', quickAdd],
	['Record spend', recordSpend]
])('a receipt for a month without a budget, in %s', (_, lookUp) => {
	async function scan(currency: string) {
		const fields = new ExpenseFields({ pillar: 'fundamentals' });
		const draft = { source: 'ocr' as const, total: 12, currency, date: '2026-12-20' };
		fillFromReceipt(fields, draft, undefined, { budget: await lookUp() });
		return fields;
	}

	it('asks for the amount in the latest budget’s currency', async () => {
		budgets = [budget('2026-10', 'EUR')];
		const f = await scan('USD');
		expect([f.amount, f.amountNote]).toEqual([
			'',
			'This receipt is in USD. Enter the amount in EUR.'
		]);
		expect(f.budgetQuestion).toBeNull();
		expect(calls).toEqual(lookups);
	});

	it('fills in a total in the latest budget’s currency', async () => {
		budgets = [budget('2026-10', 'EUR')];
		const f = await scan('EUR');
		expect([f.amount, f.amountNote, f.budgetQuestion]).toEqual(['12.00', '', null]);
	});

	it('takes the highest month as the latest, also one to come, in any order', async () => {
		const months = [budget('2026-10', 'USD'), budget('2027-02', 'EUR'), budget('2026-11', 'GBP')];
		for (budgets of [months, months.toReversed()]) {
			const f = await scan('USD');
			expect([f.amount, f.amountNote]).toEqual([
				'',
				'This receipt is in USD. Enter the amount in EUR.'
			]);
		}
	});

	it('asks about a latest budget in USD, and Yes changes that one', async () => {
		budgets = [budget('2027-02', 'USD'), budget('2026-10', 'USD')];
		const f = await scan('EUR');
		expect([f.amount, f.amountNote]).toEqual(['', '']);
		expect(f.budgetQuestion).toEqual({
			month: '2026-12',
			currency: 'EUR',
			total: '12.00',
			latest: 'February 2027'
		});

		const { month, currency } = f.budgetQuestion!;
		expect((await change({ month, currency })).status).toBe(204);
		expect(patches).toEqual([
			[
				'/v1/budget/snapshots/budget-2027-02',
				{
					monthStart: '2027-02-01',
					netSalary: 2000,
					targetShares: { fundamentals: 0.6, futureYou: 0.4 },
					currencyCode: 'EUR'
				}
			]
		]);
		answerBudgetQuestion(f, true);
		expect(f.amount).toBe('12.00');
		// The next scan finds it changed.
		expect((await scan('EUR')).amount).toBe('12.00');
	});

	it('No asks for the amount in dollars', async () => {
		budgets = [budget('2026-10', 'USD')];
		const f = await scan('EUR');
		answerBudgetQuestion(f, false);
		expect([f.amount, f.amountNote]).toEqual([
			'',
			'This receipt is in EUR. Enter the amount in USD.'
		]);
		expect(patches).toEqual([]);
	});

	it('fills in the total and names its currency without any budget', async () => {
		const f = await scan('EUR');
		expect([f.amount, f.amountNote]).toEqual(['12.00', 'This receipt is in EUR.']);
		expect(f.budgetQuestion).toBeNull();
	});

	it('leaves the amount to the user when the latest budget cannot be read', async () => {
		budgets = [budget('2026-10', 'EUR')];
		listFails = true;
		const f = await scan('EUR');
		expect([f.amount, f.amountNote]).toEqual([
			'',
			'This receipt is in EUR. We couldn’t check your budget’s currency, so enter the amount yourself.'
		]);
	});

	it('uses the month’s own budget when it has one, in one request', async () => {
		budgets = [budget('2027-02', 'EUR'), budget('2026-12', 'USD')];
		expect((await scan('USD')).amount).toBe('12.00');
		expect(calls).toEqual(lookups.slice(0, 1));
		expect((await scan('EUR')).budgetQuestion).toEqual({
			month: '2026-12',
			currency: 'EUR',
			total: '12.00'
		});
	});
});

describe('Yes for a month without a budget', () => {
	const yes = () => change({ month: '2026-12', currency: 'EUR' });

	it('keeps every guard for the latest budget', async () => {
		budgets = [budget('2026-10', 'USD'), budget('2026-11', 'GBP')];
		await expect(yes()).rejects.toMatchObject({ status: 409 });
		budgets = [budget('2026-10', 'USD'), budget('2026-11', 'EUR')];
		expect((await yes()).status).toBe(204);
		budgets = [{ ...budget('2026-11', 'USD'), targetShares: undefined as never }];
		await expect(yes()).rejects.toMatchObject({ status: 502 });
		budgets = [budget('2026-11', 'USD')];
		listFails = true;
		await expect(yes()).rejects.toMatchObject({ status: 502 });
		expect(patches).toEqual([]);
	});

	it('is refused without any budget', async () => {
		await expect(yes()).rejects.toMatchObject({ status: 409 });
	});

	it('leaves the latest budget alone when the month has its own', async () => {
		budgets = [budget('2027-02', 'USD'), budget('2026-12', 'USD')];
		expect((await yes()).status).toBe(204);
		expect(budgets.map((b) => b.currencyCode)).toEqual(['USD', 'EUR']);
	});
});
