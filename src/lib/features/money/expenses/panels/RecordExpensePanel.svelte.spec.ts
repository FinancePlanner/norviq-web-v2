import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { photo, pickPhoto } from '../../__fixtures__/photo.js';
import type { RecordExpenseFormVM } from '../vm.js';
import RecordExpensePanel, { scanChunk } from './RecordExpensePanel.svelte';

// The enhance callback is handed over here, so a test can answer the save.
type Answer = (input: { result: unknown }) => Promise<void>;
const forms = vi.hoisted(() => ({ submit: null as null | ((input: unknown) => Promise<Answer>) }));
vi.mock('$app/forms', () => ({
	enhance: (_: HTMLFormElement, submit: (input: unknown) => Promise<Answer>) => {
		forms.submit = submit;
	}
}));
vi.mock('$app/navigation', () => ({
	goto: () => Promise.resolve(),
	refreshAll: () => Promise.resolve()
}));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en', features: {}, billingUnknown: true } }
}));

const CATEGORY = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const vm: RecordExpenseFormVM = {
	monthQuery: '2026-12',
	title: '',
	amount: '',
	pillar: 'fundamentals',
	categories: [{ id: CATEGORY, name: 'Snacks', pillarKey: 'fun', pillarLabel: 'Fun' }],
	selectedCategory: '',
	notes: '',
	splitMode: 'personal',
	userSharePercent: '100',
	hasPartner: false,
	error: ''
};

let scanned: unknown;
let currency: string;
const { load } = scanChunk;
beforeEach(() => {
	currency = 'EUR';
	vi.stubGlobal(
		'BarcodeDetector',
		class {
			detect = () => Promise.resolve([{ rawValue: 'A:123456789*O:12.30' }]);
		}
	);
	const answer = (url: string, init?: RequestInit) => {
		if (!url.startsWith('/expenses/budget-currency')) return Response.json(scanned);
		if (init?.method !== 'POST') return Response.json({ month: '2026-12', currency });
		({ currency } = JSON.parse(init.body as string) as { currency: string });
		return new Response(null, { status: 204 });
	};
	vi.stubGlobal('fetch', (url: string, init?: RequestInit) => Promise.resolve(answer(url, init)));
});
afterEach(() => {
	scanChunk.load = load;
	vi.unstubAllGlobals();
});

async function scan(draft: Record<string, unknown>, suggestion?: unknown) {
	scanned = { recognized: true, draft: { source: 'qr', total: 12.3, ...draft }, suggestion };
	await expect.element(page.getByRole('button', { name: 'Scan receipt photo' })).toBeVisible();
	pickPhoto(await photo());
}

const field = (name: string) => page.getByLabelText(name, { exact: true });

describe('Record spend', () => {
	it('fills its fields from a receipt, with the suggested category', async () => {
		render(RecordExpensePanel, { vm });
		await scan(
			{ merchant: 'Example Market', currency: 'EUR', date: '2026-12-20' },
			{ pillar: 'fun', categoryId: CATEGORY, categoryName: 'Snacks', basis: 'history' }
		);
		await expect.element(field('Title')).toHaveValue('Example Market');
		await expect.element(field('Amount')).toHaveValue(12.3);
		await expect.element(field('Date')).toHaveValue('2026-12-20');
		await expect.element(field('Category (optional)')).toHaveValue(CATEGORY);

		await field('Pillar').selectOptions('futureYou');
		await expect.element(field('Category (optional)')).toHaveValue('');
	});

	it('never fills in the amount of a receipt in another currency', async () => {
		render(RecordExpensePanel, { vm });
		await scan({ currency: 'USD' });
		await expect
			.element(page.getByText('This receipt is in USD. Enter the amount in EUR.'))
			.toBeVisible();
		await expect.element(field('Amount')).toHaveValue(null);
	});

	it('sees a changed budget currency, and keeps its fields when the page reloads', async () => {
		currency = 'USD';
		const { rerender } = render(RecordExpensePanel, { vm });
		await scan({ merchant: 'Example Market', currency: 'EUR' });
		await field('Notes').fill('With Ana');
		await page.getByRole('button', { name: 'Yes', exact: true }).click();
		await expect.element(field('Amount')).toHaveValue(12.3);
		await rerender({ vm: { ...vm } });
		await expect.element(field('Title')).toHaveValue('Example Market');
		await expect.element(field('Amount')).toHaveValue(12.3);
		await expect.element(field('Notes')).toHaveValue('With Ana');

		await scan({ currency: 'EUR', total: 5 });
		await expect.element(field('Amount')).toHaveValue(5);
	});

	it('says when the scan could not be loaded, and still works', async () => {
		scanChunk.load = () => Promise.reject(new Error('offline'));
		render(RecordExpensePanel, { vm });
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Couldn’t load receipt scanning. Enter the expense manually.');
		await expect.element(field('Title')).toBeVisible();
	});

	it('keeps the notes, the date and the receipt after a failed save', async () => {
		render(RecordExpensePanel, { vm });
		await scan({ merchant: 'Example Market', currency: 'EUR', date: '2026-12-20' });
		await expect.element(field('Title')).toHaveValue('Example Market');
		await field('Notes').fill('With Ana');

		const formElement = document.querySelector('form')!;
		const answer = await forms.submit?.({ formElement, cancel: () => {} });
		await answer?.({
			result: {
				type: 'failure',
				status: 400,
				data: { vm: { ...vm, notes: 'With Ana', error: 'Could not save expense. Try again.' } }
			}
		});
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Could not save expense. Try again.');
		await expect.element(field('Notes')).toHaveValue('With Ana');
		await expect.element(field('Date')).toHaveValue('2026-12-20');
		expect(new FormData(document.querySelector('form')!).get('receipt_source')).toBe('qr');
	});
});
