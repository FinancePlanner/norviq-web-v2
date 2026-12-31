import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { photo, pickPhoto } from '../__fixtures__/photo.js';
import QuickExpenseModal from './QuickExpenseModal.svelte';

const nav = vi.hoisted(() => ({
	refreshAll: vi.fn<() => Promise<void>>(() => Promise.resolve()),
	beforeNavigate: () => {}
}));
vi.mock('$app/navigation', () => nav);
const app = vi.hoisted(() => ({
	page: { data: { locale: 'en', features: {}, billingUnknown: true } }
}));
vi.mock('$app/state', () => app);

const CATEGORY = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const receipt = {
	source: 'qr',
	merchant: 'Example Market',
	total: 12.3,
	currency: 'EUR',
	date: '2026-12-20',
	taxTotal: 2.3,
	lineItems: [
		{ description: 'Milk', amount: 1.98, quantity: 2 },
		{ description: 'Bread', amount: 1.2 }
	]
};
const suggestion = {
	pillar: 'fun',
	categoryId: CATEGORY,
	categoryName: 'Snacks',
	basis: 'history'
};

let posted: FormData | null;
let saveAnswer: () => Response;
let budget: (init?: RequestInit) => Response | Promise<Response>;
let scanned: unknown;
let changed: unknown;

beforeEach(() => {
	posted = null;
	saveAnswer = () => new Response(null, { status: 204 });
	budget = () => Response.json({ month: '2026-12', currency: 'EUR' });
	scanned = { recognized: true, draft: receipt, suggestion };
	nav.refreshAll.mockClear();
	vi.stubGlobal(
		'BarcodeDetector',
		class {
			detect = () => Promise.resolve([{ rawValue: 'A:123456789*O:12.30' }]);
		}
	);
	vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
		if (url === '/expenses/receipt/parse-qr') return Promise.resolve(Response.json(scanned));
		if (url === '/expenses/budget-currency') {
			changed = init?.body;
			return Promise.resolve(new Response(null, { status: 204 }));
		}
		if (url === '/expenses/budget-currency?month=2026-12') return Promise.resolve(budget(init));
		if (url !== '/dashboard/quick-expense') throw new Error(`unexpected request to ${url}`);
		posted = init?.body as FormData;
		return Promise.resolve(saveAnswer());
	});
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const scan = async () => pickPhoto(await photo());
const field = (name: string) => page.getByLabelText(name, { exact: true });
const save = () => page.getByRole('button', { name: 'Save expense' }).click();

describe('Quick Add', () => {
	it('fills itself from a receipt, saves it and reloads the page’s data', async () => {
		render(QuickExpenseModal, { open: true });
		await scan();
		await expect.element(field('Title')).toHaveValue('Example Market');
		await expect.element(field('Amount')).toHaveValue('12.30');
		await expect.element(field('Pillar')).toHaveValue('fun');
		await expect.element(field('Date')).toHaveValue('2026-12-20');
		await expect.element(field('Notes')).toHaveValue('2 × Milk 1.98\nBread 1.20');
		await expect.element(page.getByText('Category: Snacks')).toBeVisible();

		await save();
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		expect(nav.refreshAll).toHaveBeenCalledOnce();
		expect(Object.fromEntries(posted ?? [])).toMatchObject({
			title: 'Example Market',
			amount: '12.30',
			pillar: 'fun',
			category_id: CATEGORY,
			receipt_source: 'qr',
			receipt_vat_total: '2.3'
		});
	});

	it('leaves the amount empty for a receipt in another currency, and says why', async () => {
		scanned = { recognized: true, draft: { ...receipt, currency: 'USD' } };
		render(QuickExpenseModal, { open: true });
		await scan();
		await expect
			.element(page.getByText('This receipt is in USD. Enter the amount in EUR.'))
			.toBeVisible();
		await expect.element(field('Amount')).toHaveValue('');
	});

	it('claims no mismatch, and fills no amount, when the budget’s currency cannot be checked', async () => {
		for (const answer of [Response.json(null), new Response('', { status: 502 })]) {
			budget = () => answer;
			const { unmount } = render(QuickExpenseModal, { open: true });
			await scan();
			await expect
				.element(page.getByText('We couldn’t check your budget’s currency'))
				.toBeInTheDocument();
			await expect.element(field('Title')).toHaveValue('Example Market');
			await expect.element(field('Amount')).toHaveValue('');
			await unmount();
		}
	});

	it('waits 5 seconds for the currency, then goes on without it', async () => {
		const timer = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal);
		const asked = vi.fn<() => void>();
		budget = (init) =>
			new Promise((_, reject) => {
				asked();
				init?.signal?.addEventListener('abort', () => reject(new Error('timed out')));
			});
		render(QuickExpenseModal, { open: true });
		await scan();
		await expect.poll(() => asked.mock.calls.length).toBe(1);
		expect(timeout).toHaveBeenCalledWith(5000);
		timer.abort();
		await expect
			.element(page.getByText('We couldn’t check your budget’s currency'))
			.toBeInTheDocument();
	});

	it('changes the budget of the month it looked up, and puts the cursor in the amount', async () => {
		budget = () => Response.json({ month: '2026-12', currency: 'USD' });
		render(QuickExpenseModal, { open: true });
		await scan();
		await page.getByRole('button', { name: 'Yes', exact: true }).click();
		await expect.element(field('Amount')).toHaveValue('12.30');
		await expect.element(field('Amount')).toHaveFocus();
		await expect.element(field('Notes')).toHaveValue('2 × Milk 1.98\nBread 1.20');
		expect(changed).toBe('{"month":"2026-12","currency":"EUR"}');
		expect(nav.refreshAll).toHaveBeenCalledOnce();
	});

	it('clears the suggested category when the pillar changes', async () => {
		render(QuickExpenseModal, { open: true });
		await scan();
		await expect.element(page.getByText('Category: Snacks')).toBeVisible();
		await field('Pillar').selectOptions('fundamentals');
		await expect.element(page.getByText('Category: Snacks')).not.toBeInTheDocument();
		await save();
		await expect.poll(() => posted?.get('pillar')).toBe('fundamentals');
		expect(posted?.has('category_id')).toBe(false);
	});

	it('keeps what was entered after a failed save', async () => {
		saveAnswer = () => Response.json({ error: 'Could not save expense. Try again.' });
		render(QuickExpenseModal, { open: true });
		await field('Title').fill('Lunch');
		await field('Amount').fill('9.50');
		await field('Notes').fill('With Ana');
		await save();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Could not save expense. Try again.');
		await expect.element(field('Notes')).toHaveValue('With Ana');
		expect(nav.refreshAll).not.toHaveBeenCalled();
	});

	it('takes focus on opening and gives it back on Escape, and starts empty again', async () => {
		const opener = document.createElement('button');
		document.body.appendChild(opener);
		opener.focus();
		const { rerender } = render(QuickExpenseModal, { open: false });
		await rerender({ open: true });
		await expect.element(field('Title')).toHaveFocus();
		await field('Title').fill('Lunch');
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.activeElement === opener).toBe(true);
		opener.remove();

		await rerender({ open: false });
		await rerender({ open: true });
		await expect.element(field('Title')).toHaveValue('');
	});
});
