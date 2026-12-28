import type { ReceiptDraft } from './types.js';

export interface ExpenseStart {
	pillar: string;
	title?: string;
	amount?: string;
	date?: string;
	notes?: string;
	category?: string;
}

/**
 * The fields of Record spend and Quick Add that a receipt scan can fill in
 * (receipt-fill.ts). Each form has its own instance, because both can be on the
 * page together.
 */
export class ExpenseFields {
	title = $state('');
	amount = $state<string | number | null>('');
	date = $state('');
	notes = $state('');
	category = $state('');
	/** The suggested category's name, for a form without a category picker. */
	categoryName = $state('');
	/** Why a scan left the amount to the user; '' when it did not. */
	amountNote = $state('');
	/** The scan behind the fields, saved with the expense (ReceiptHiddenFields). */
	receipt = $state.raw<ReceiptDraft | null>(null);
	/** The notes the last scan wrote: the next one may replace them, never typed ones. */
	scannedNotes = '';
	#pillar = $state('');
	#suggested = '';

	constructor({ pillar, title, amount, date, notes, category }: ExpenseStart) {
		this.#pillar = pillar;
		this.title = title ?? '';
		this.amount = amount ?? '';
		this.date = date ?? '';
		this.notes = notes ?? '';
		this.category = category ?? '';
	}

	get pillar(): string {
		return this.#pillar;
	}

	/** A suggested category belongs to the suggested pillar, so another pillar drops it. */
	set pillar(key: string) {
		if (key !== this.#pillar) this.suggestCategory();
		this.#pillar = key;
	}

	/** Picks a category for the user, or without one takes the last suggestion back. */
	suggestCategory(id = '', name = '') {
		if (!id && this.category !== this.#suggested) return;
		this.category = this.#suggested = id;
		this.categoryName = name;
	}
}
