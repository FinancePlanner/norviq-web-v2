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
	// null is a month without a budget, undefined a lookup that failed.
	{
		suggestion,
		currency,
		categories
	}: Pick<ReceiptContext, 'categories'> & {
		currency: string | null | undefined;
		suggestion?: ReceiptSuggestion;
	}
) =>
	fillFromReceipt(f, receipt, suggestion, {
		budget: currency === undefined ? null : { month: '2026-12', currency },
		categories
	});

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

	it('never fills in the amount of a receipt in another currency', () => {
		const f = make();
		fill(f, draft(), { currency: 'EUR' });
		fill(f, draft({ currency: 'USD' }), { currency: 'EUR' });
		expect(f.amount).toBe('');
		expect(f.amountNote).toBe('This receipt is in USD. Enter the amount in EUR.');

		fill(f, draft(), { currency: 'EUR' });
		expect([f.amount, f.amountNote]).toEqual(['12.30', '']);
	});

	it('leaves the amount to the user when the budget’s currency could not be looked up', () => {
		const f = make();
		fill(f, draft({ currency: 'USD' }), { currency: undefined });
		expect(f.amount).toBe('');
		expect(f.amountNote).toBe(
			'This receipt is in USD. We couldn’t check your budget’s currency, so enter the amount yourself.'
		);
		expect(f.budgetQuestion).toBeNull();
	});

	it('fills in the total and names the currency when the month has no budget', () => {
		const f = make();
		fill(f, draft({ currency: 'EUR' }), { currency: null });
		expect([f.amount, f.amountNote]).toEqual(['12.30', 'This receipt is in EUR.']);
		expect(f.budgetQuestion).toBeNull();
	});

	it('asks for the budget’s currency only when the budget is in USD', () => {
		const f = make();
		fill(f, draft({ currency: 'eur' }), { currency: 'USD' });
		expect([f.amount, f.amountNote]).toEqual(['', '']);
		expect(f.budgetQuestion).toEqual({ month: '2026-12', currency: 'EUR', total: '12.30' });

		// The next scan replaces the open question.
		fill(f, draft({ currency: 'BRL', total: 7 }), { currency: 'USD' });
		expect(f.budgetQuestion).toEqual({ month: '2026-12', currency: 'BRL', total: '7.00' });
		fill(f, draft({ currency: 'USD' }), { currency: 'USD' });
		expect([f.amount, f.budgetQuestion]).toEqual(['12.30', null]);

		fill(f, draft({ currency: 'EUR' }), { currency: 'GBP' });
		expect([f.amount, f.budgetQuestion]).toEqual(['', null]);
		expect(f.amountNote).toBe('This receipt is in EUR. Enter the amount in GBP.');
		// Not a code the budget could be changed to.
		fill(f, draft({ currency: 'EURO' }), { currency: 'USD' });
		expect(f.budgetQuestion).toBeNull();
	});

	it('fills in the total of a receipt that names no currency', () => {
		for (const currency of ['EUR', 'USD', null, undefined]) {
			const f = make();
			fill(f, draft({ currency: null, total: 5 }), { currency });
			expect([f.amount, f.amountNote]).toEqual(['5.00', '']);
		}
	});

	describe('after an earlier scan', () => {
		const scanned = () => {
			const f = make();
			fill(f, draft(), { currency: 'EUR', suggestion: history });
			expect([f.title, f.amount, f.pillar]).toEqual(['Example Market', '12.30', 'fun']);
			return f;
		};

		it('clears an amount the next receipt does not have', () => {
			const f = scanned();
			fill(f, draft({ total: null }), { currency: 'EUR' });
			expect(f.amount).toBe('');
		});

		it('replaces the title when the next receipt has no seller’s name', () => {
			const f = scanned();
			fill(f, draft({ source: 'qr', merchant: null, taxId: '123456789' }), { currency: 'EUR' });
			expect(f.title).toBe('Receipt · 123456789');
			fill(f, draft({ source: 'qr', merchant: null }), { currency: 'EUR' });
			expect(f.title).toBe('Receipt');
		});

		it('takes back a suggested pillar when the next receipt has no suggestion', () => {
			const f = scanned();
			fill(f, draft(), { currency: 'EUR' });
			expect([f.pillar, f.category]).toEqual(['fundamentals', '']);
		});

		it('keeps what the user changed in between', () => {
			const f = scanned();
			f.title = 'Lunch';
			f.amount = 9.5;
			f.date = '2026-12-24';
			f.pillar = 'futureYou';
			for (const next of [draft({ merchant: 'Corner Shop', total: 7 }), draft({ total: null })]) {
				fill(f, next, { currency: 'EUR', suggestion: history });
				expect([f.title, f.amount, f.date, f.pillar]).toEqual([
					'Lunch',
					9.5,
					'2026-12-24',
					'futureYou'
				]);
				// It belongs to the pillar the user did not want.
				expect(f.category).toBe('');
			}
			expect(f.receipt?.merchant).toBe('Example Market');
		});
	});

	it('does not overwrite what was typed before the first scan', () => {
		const f = make();
		f.title = 'Lunch';
		f.amount = '9.99';
		fill(f, draft({ currency: 'USD' }), { currency: 'EUR' });
		expect([f.title, f.amount]).toEqual(['Lunch', '9.99']);
		expect(f.amountNote).toBe('This receipt is in USD. Enter the amount in EUR.');
	});

	it('replaces what the form started with, and goes back to it', () => {
		// Record spend opened from a recurring expense.
		const f = new ExpenseFields({ pillar: 'fun', title: 'Internet', amount: '30.00' });
		fill(f, draft({ merchant: null, total: 31.5 }), { currency: 'EUR' });
		expect([f.title, f.amount]).toEqual(['Internet', '31.50']);
		fill(f, draft({ total: null }), { currency: 'EUR' });
		expect([f.title, f.amount, f.pillar]).toEqual(['Example Market', '30.00', 'fun']);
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

		const other = { id: 'other', pillarKey: 'fun' };
		fill(f, draft(), { currency: 'EUR', suggestion: history, categories: [other] });
		expect(f.category).toBe('');
		fill(f, draft(), {
			currency: 'EUR',
			suggestion: history,
			categories: [other, { id: GROCERIES, pillarKey: 'fun' }]
		});
		expect(f.category).toBe(GROCERIES);
	});

	it('clears a picked category of another pillar when a scan changes the pillar', () => {
		const categories = [
			{ id: 'rent', pillarKey: 'fundamentals' },
			{ id: 'games', pillarKey: 'fun' },
			{ id: 'any', pillarKey: '' }
		];
		const pick = (category: string, suggestion?: ReceiptSuggestion) => {
			const f = make();
			f.category = category;
			fill(f, draft(), { currency: 'EUR', suggestion, categories });
			return [f.pillar, f.category];
		};
		const fun: ReceiptSuggestion = { pillar: 'fun', basis: 'model' };
		expect(pick('rent', fun)).toEqual(['fun', '']);
		expect(pick('games', fun)).toEqual(['fun', 'games']);
		expect(pick('any', fun)).toEqual(['fun', 'any']);
		expect(pick('games')).toEqual(['fundamentals', 'games']);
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
