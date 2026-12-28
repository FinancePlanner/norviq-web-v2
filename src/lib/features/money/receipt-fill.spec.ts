import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseFields } from './expenses/expense-fields.svelte.js';
import type { ReceiptDraft, ReceiptSuggestion } from './expenses/types.js';
import { fillFromReceipt, type ReceiptContext } from './receipt-fill.js';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const GROCERIES = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const draft = (over: Partial<ReceiptDraft> = {}): ReceiptDraft => ({
	source: 'ocr',
	merchant: 'Example Market',
	total: 12.3,
	currency: 'EUR',
	date: '2026-12-20',
	...over
});
const history: ReceiptSuggestion = {
	pillar: 'fun',
	categoryId: GROCERIES,
	categoryName: 'Snacks',
	basis: 'history'
};
const make = () => new ExpenseFields({ pillar: 'fundamentals' });
const fill = (
	f: ExpenseFields,
	receipt: ReceiptDraft,
	{ suggestion, ...context }: ReceiptContext & { suggestion?: ReceiptSuggestion }
) => fillFromReceipt(f, receipt, suggestion, context);

describe('fillFromReceipt', () => {
	it('fills the fields from a receipt in the budget’s currency', () => {
		const f = make();
		fill(f, draft(), { currency: 'eur' });
		expect([f.title, f.amount, f.date, f.amountNote]).toEqual([
			'Example Market',
			'12.30',
			'2026-12-20',
			''
		]);
		expect([f.pillar, f.category]).toEqual(['fundamentals', '']);
	});

	it('never keeps an amount for a receipt in another currency', () => {
		const f = make();
		f.amount = '9.99';
		fill(f, draft({ currency: 'USD' }), { currency: 'EUR' });
		expect(f.amount).toBe('');
		expect(f.amountNote).toBe('This receipt is in USD. Enter the amount in EUR.');

		fill(f, draft(), { currency: 'EUR' });
		expect([f.amount, f.amountNote]).toEqual(['12.30', '']);
	});

	it('claims no mismatch when there is no budget, or the receipt names no currency', () => {
		const f = make();
		fill(f, draft({ currency: 'USD' }), { currency: null });
		expect([f.amount, f.amountNote]).toEqual(['12.30', '']);
		fill(f, draft({ currency: null, total: 5 }), { currency: 'EUR' });
		expect([f.amount, f.amountNote]).toEqual(['5.00', '']);
	});

	it('leaves the amount to the user when the budget’s currency could not be checked', () => {
		const f = make();
		fill(f, draft({ currency: 'USD' }), { currency: undefined });
		expect(f.amount).toBe('');
		expect(f.amountNote).toBe(
			'This receipt is in USD. We couldn’t check your budget’s currency, so enter the amount yourself.'
		);
	});

	it('does not overwrite typed notes, and replaces those of an earlier scan', () => {
		const milk = [{ description: 'Milk', amount: 1.98, quantity: 2 }];
		const f = make();
		fill(f, draft({ lineItems: milk }), { currency: 'EUR' });
		expect(f.notes).toBe('2 × Milk 1.98');
		fill(f, draft({ lineItems: [{ description: 'Bread', amount: 1.2 }] }), {
			currency: 'EUR'
		});
		expect(f.notes).toBe('Bread 1.20');

		f.notes = 'Lunch with Ana';
		fill(f, draft({ lineItems: milk }), { currency: 'EUR' });
		expect(f.notes).toBe('Lunch with Ana');
	});

	it('drops the suggested category with its pillar, but not one the user chose', () => {
		const f = make();
		fill(f, draft(), { currency: 'EUR', suggestion: history });
		expect([f.pillar, f.category, f.categoryName]).toEqual(['fun', GROCERIES, 'Snacks']);
		f.pillar = 'fundamentals';
		expect([f.category, f.categoryName]).toEqual(['', '']);

		f.category = 'chosen';
		f.pillar = 'fun';
		expect(f.category).toBe('chosen');
	});

	it('drops an earlier suggestion when the next receipt has none', () => {
		const f = make();
		fill(f, draft(), { currency: 'EUR', suggestion: history });
		fill(f, draft(), { currency: 'EUR' });
		expect(f.category).toBe('');
	});

	it('takes only a pillar and a category that the form can show', () => {
		const f = make();
		fill(f, draft(), { currency: 'EUR', suggestion: { ...history, pillar: 'pets' } });
		expect([f.pillar, f.category]).toEqual(['fundamentals', '']);

		const { categoryName: _, ...unnamed } = history;
		fill(f, draft(), { currency: 'EUR', suggestion: unnamed });
		expect([f.pillar, f.category]).toEqual(['fun', '']);

		fill(f, draft(), { currency: 'EUR', suggestion: history, categories: [{ id: 'other' }] });
		expect(f.category).toBe('');
		fill(f, draft(), {
			currency: 'EUR',
			suggestion: history,
			categories: [{ id: GROCERIES }]
		});
		expect(f.category).toBe(GROCERIES);
	});

	describe('for a receipt without a date', () => {
		const zone = process.env.TZ;
		beforeEach(() => {
			process.env.TZ = 'America/New_York';
			// 23:30 on the 30th in New York, the 31st in UTC.
			vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T04:30:00Z') });
		});
		afterEach(() => {
			vi.useRealTimers();
			if (zone === undefined) delete process.env.TZ;
			else process.env.TZ = zone;
		});

		it('sets today in the reader’s own time zone', () => {
			const f = make();
			fill(f, draft({ date: null }), { currency: 'EUR' });
			expect(f.date).toBe('2026-12-30');
		});
	});
});
