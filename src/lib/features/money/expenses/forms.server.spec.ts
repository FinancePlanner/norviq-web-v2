import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiJSON = vi.fn<(event: unknown, method: string, path: string, body?: unknown) => unknown>();
const apiFetch =
	vi.fn<
		(
			event: unknown,
			method: string,
			path: string,
			body?: string,
			opts?: { query?: unknown }
		) => Promise<Response>
	>();
vi.mock('#lib/server/api.js', () => ({
	apiFetch: (...args: Parameters<typeof apiFetch>) => apiFetch(...args),
	apiJSON: (...args: Parameters<typeof apiJSON>) => apiJSON(...args)
}));

const { loadRecordExpenseFormVM, receiptMetadataFromForm, submitRecordExpense } =
	await import('./forms.server.js');

const form = (fields: Record<string, string>) => {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, v);
	return fd;
};
const submit = (fields: Record<string, string>) =>
	submitRecordExpense({
		request: new Request('http://x/expenses/record', { method: 'POST', body: form(fields) })
	} as Parameters<typeof submitRecordExpense>[0]);
const spend = {
	title: 'Groceries',
	amount: '12.30',
	pillar: 'fundamentals',
	occurred_on: '2026-12-20'
};
const posted = () => apiJSON.mock.calls.find(([, method]) => method === 'POST')?.[3];

let save: () => Promise<unknown>;
beforeEach(() => {
	save = () => Promise.resolve({});
	apiJSON.mockReset();
	apiJSON.mockImplementation((_, method) => {
		return method === 'POST' ? save() : Promise.resolve([]);
	});
	apiFetch.mockReset();
	apiFetch.mockImplementation(() => Promise.resolve(Response.json([])));
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('receiptMetadataFromForm', () => {
	it('keeps the VAT total', () => {
		expect(
			receiptMetadataFromForm(
				form({
					receipt_source: 'qr',
					receipt_merchant: 'Example Market',
					receipt_tax_id: '123456789',
					receipt_currency: 'EUR',
					receipt_total: '12.3',
					receipt_vat_total: '2.3',
					receipt_issued_on: '2026-12-20'
				})
			)
		).toEqual({
			source: 'qr',
			merchant: 'Example Market',
			taxIdentifier: '123456789',
			currency: 'EUR',
			total: 12.3,
			vatTotal: 2.3,
			issuedOn: '2026-12-20'
		});
	});

	it('leaves out totals the receipt did not have', () => {
		expect(
			receiptMetadataFromForm(
				form({ receipt_source: 'ocr', receipt_total: '', receipt_vat_total: '' })
			)
		).toEqual({ source: 'ocr' });
		expect(receiptMetadataFromForm(form({}))).toBeUndefined();
	});
});

describe('submitRecordExpense', () => {
	it('sends notes only when there are some', async () => {
		await expect(submit({ ...spend, notes: ' Milk 1.98\r\nBread 1.20 ' })).rejects.toMatchObject({
			status: 303
		});
		expect(posted()).toMatchObject({ notes: 'Milk 1.98\nBread 1.20' });

		apiJSON.mockClear();
		await expect(submit({ ...spend, notes: ' ' })).rejects.toMatchObject({ status: 303 });
		expect(posted()).not.toHaveProperty('notes');
	});

	it('hands the notes back after a failed save', async () => {
		save = () => Promise.reject(new Error('backend down'));
		const result = await submit({ ...spend, notes: 'Milk 1.98' });
		expect(result).toMatchObject({
			status: 400,
			data: { vm: { notes: 'Milk 1.98', error: 'Could not save expense. Try again.' } }
		});
	});
});

describe('loadRecordExpenseFormVM', () => {
	const load = () =>
		loadRecordExpenseFormVM({} as Parameters<typeof loadRecordExpenseFormVM>[0], '2026-12', '');

	it('carries the month’s budget currency, null when the lookup failed', async () => {
		apiFetch.mockResolvedValueOnce(Response.json([{ currencyCode: 'eur' }]));
		expect((await load()).budget).toEqual({ month: '2026-12', currency: 'EUR' });
		expect(apiFetch.mock.calls.map(([, , path, , opts]) => [path, opts?.query])).toEqual([
			['/v1/budget/snapshots', { year: 2026, month: 12 }]
		]);
		expect((await load()).budget).toEqual({ month: '2026-12', currency: null });
		apiFetch.mockResolvedValueOnce(new Response('down', { status: 503 }));
		expect((await load()).budget).toBeNull();
	});
});
