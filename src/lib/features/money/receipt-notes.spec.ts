import { afterEach, describe, expect, it, vi } from 'vitest';
import { receiptNotes } from './receipt-notes.js';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

afterEach(() => {
	app.page.data.locale = 'en';
});

const items = [
	{ description: 'Milk', amount: 1.98, quantity: 2 },
	{ description: 'Bread', amount: 1.2 }
];

describe('receiptNotes', () => {
	it('writes one line per item, without a quantity that is missing or 1', () => {
		expect(receiptNotes({ source: 'ocr', lineItems: items })).toBe('2 × Milk 1.98\nBread 1.20');
		expect(
			receiptNotes({
				source: 'ocr',
				lineItems: [{ description: 'Bread', amount: 1.2, quantity: 1 }]
			})
		).toBe('Bread 1.20');
	});

	it('writes amounts in the interface language, without grouping', () => {
		app.page.data.locale = 'pt-PT';
		expect(receiptNotes({ source: 'ocr', lineItems: items })).toBe('2 × Milk 1,98\nBread 1,20');
		expect(
			receiptNotes({ source: 'ocr', lineItems: [{ description: 'TV', amount: 12345.6 }] })
		).toBe('TV 12345,60');
	});

	it('writes a fractional quantity in the interface language, without rounding it', () => {
		const apples = {
			source: 'ocr',
			lineItems: [{ description: 'Apples', amount: 0.7, quantity: 0.3525 }]
		};
		expect(receiptNotes(apples)).toBe('0.3525 × Apples 0.70');
		app.page.data.locale = 'pt-PT';
		expect(receiptNotes(apples)).toBe('0,3525 × Apples 0,70');
	});

	it('is empty without items', () => {
		expect(receiptNotes({ source: 'qr' })).toBe('');
		expect(receiptNotes({ source: 'qr', lineItems: [] })).toBe('');
		expect(receiptNotes({ source: 'qr', lineItems: null })).toBe('');
	});
});
