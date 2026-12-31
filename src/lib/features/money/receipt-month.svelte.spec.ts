import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { photo, pickPhoto } from './__fixtures__/photo.js';
import QuickExpenseModal from './expenses/QuickExpenseModal.svelte';
import RecordExpensePanel from './expenses/panels/RecordExpensePanel.svelte';
import type { MonthBudget } from './expenses/types.js';
import type { RecordExpenseFormVM } from './expenses/vm.js';

// An expense is saved in the budget of its own month. It is January 2027, the open
// page shows January, and the receipts are mostly of December.

vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$app/navigation', () => ({
	goto: () => Promise.resolve(),
	refreshAll: () => Promise.resolve(),
	beforeNavigate: () => {}
}));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en', features: {}, billingUnknown: true } }
}));

const vm: RecordExpenseFormVM = {
	monthQuery: '2027-01',
	title: '',
	amount: '',
	pillar: 'fundamentals',
	categories: [],
	selectedCategory: '',
	notes: '',
	splitMode: 'personal',
	userSharePercent: '100',
	hasPartner: false,
	error: ''
};

/** Each month's budget currency; null stands for a lookup that fails. */
let budgets: Record<string, string | null>;
/** The months looked up. */
let asked: string[];
/** The bodies of the "yes" answers. */
let changed: unknown[];
let scanned: Record<string, unknown>;
/** Holds the answers of the lookups back until it is resolved. */
let hold: Promise<void> | undefined;
let saveBudget: () => Promise<Response>;

function budgetOf(month: string): MonthBudget | null {
	const currency = budgets[month];
	return currency ? { month, currency } : null;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T12:00:00Z') });
	budgets = { '2027-01': 'EUR', '2026-12': 'USD' };
	asked = [];
	changed = [];
	hold = undefined;
	saveBudget = () => Promise.resolve(new Response(null, { status: 204 }));
	scanned = { source: 'qr', total: 40, currency: 'EUR', date: '2026-12-28', taxId: '500000001' };
	vi.stubGlobal(
		'BarcodeDetector',
		class {
			detect = () => Promise.resolve([{ rawValue: 'A:500000001*O:40.00' }]);
		}
	);
	vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
		const { pathname, searchParams } = new URL(input, 'http://norviq.test');
		if (pathname === '/expenses/receipt/parse-qr')
			return Response.json({ recognized: true, draft: scanned });
		if (pathname !== '/expenses/budget-currency') throw new Error(`unexpected request: ${input}`);
		if (init?.method === 'POST') {
			changed.push(init.body);
			return saveBudget();
		}
		const month = searchParams.get('month') ?? '';
		asked.push(month);
		await hold;
		return Response.json(budgetOf(month));
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const forms = [
	['Record spend', () => render(RecordExpensePanel, { vm })],
	['Quick Add', () => render(QuickExpenseModal, { open: true })]
] as const;

const field = (name: string) => page.getByLabelText(name, { exact: true });
const amount = () => (field('Amount').element() as HTMLInputElement).value;
const question = page.getByText('Is your budget in EUR?');
const button = (name: string) => page.getByRole('button', { name, exact: true });
const wait = (ms: number) =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});

async function scan() {
	await expect.element(button('Scan receipt photo')).toBeEnabled();
	pickPhoto(await photo());
}
const filled = async (total: number) => {
	await expect.poll(() => Number(amount())).toBe(total);
};

describe.each(forms)('a receipt of another month, in %s', (_, open) => {
	it('asks about the budget of the receipt’s month, and Yes changes that one', async () => {
		open();
		await scan();
		await expect.element(question).toBeVisible();
		expect(amount()).toBe('');
		expect(asked).toEqual(['2026-12']);
		await button('Yes').click();
		await filled(40);
		expect(changed).toEqual(['{"month":"2026-12","currency":"EUR"}']);
	});

	it('does not ask when only the open month’s budget is in another currency', async () => {
		budgets = { '2027-01': 'USD', '2026-12': 'EUR' };
		open();
		await scan();
		await filled(40);
		await expect.element(question).not.toBeInTheDocument();
		expect(asked).toEqual(['2026-12']);
	});

	it('goes by a date that was typed first, because the expense keeps it', async () => {
		open();
		await field('Date').fill('2027-01-03');
		await scan();
		await filled(40);
		expect(asked).toEqual(['2027-01']);
	});

	it('goes by today for a receipt without a date', async () => {
		scanned.date = null;
		open();
		await scan();
		await filled(40);
		expect(asked).toEqual(['2027-01']);
	});

	it('looks nothing up before a scan, nor for a new date when the receipt names no currency', async () => {
		scanned.currency = null;
		open();
		await expect.element(button('Scan receipt photo')).toBeEnabled();
		await field('Date').fill('2026-12-01');
		await wait(600);
		expect(asked).toEqual([]);
		await scan();
		await filled(40);
		await field('Date').fill('2027-01-03');
		await wait(600);
		expect(Number(amount())).toBe(40);
		expect(asked).toEqual(['2026-12']);
	});
});
