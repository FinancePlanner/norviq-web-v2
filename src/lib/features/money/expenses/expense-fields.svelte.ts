import type { ReceiptDraft } from './types.js';

/** What a scan can write, and take back. */
export interface ExpenseValues {
	title: string;
	amount: string;
	date: string;
	notes: string;
	pillar: string;
	category: string;
}

/** "Is your budget in EUR?", for a receipt that is, with the total that waits for a yes. */
export interface BudgetQuestion {
	month: string;
	currency: string;
	total: string;
	/** The month of the budget a yes changes, when it is another (MonthBudget). */
	latest?: string;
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
	/** What a scan says about the amount's currency; '' when there is nothing to say. */
	amountNote = $state('');
	/** Asked before the total is filled in; null when there is no question. */
	budgetQuestion = $state.raw<BudgetQuestion | null>(null);
	/** A "yes" got no answer, so the budget may have been changed all the same. */
	budgetUnsure = false;
	/** The scan behind the fields, saved with the expense (ReceiptHiddenFields). */
	receipt = $state.raw<ReceiptDraft | null>(null);
	/** What the form started with: a scan without a value goes back to it. */
	readonly start: Readonly<ExpenseValues>;
	/** What the form or the last scan wrote. A field with another value is the user's. */
	#written: ExpenseValues;
	#pillar = $state('');

	constructor(start: Pick<ExpenseValues, 'pillar'> & Partial<ExpenseValues>) {
		const { pillar, title = '', amount = '', date = '', notes = '', category = '' } = start;
		this.start = { pillar, title, amount, date, notes, category };
		this.#written = { ...this.start };
		this.#pillar = pillar;
		this.title = title;
		this.amount = amount;
		this.date = date;
		this.notes = notes;
		this.category = category;
	}

	get pillar(): string {
		return this.#pillar;
	}

	/** A suggested category belongs to the suggested pillar, so another pillar drops it. */
	set pillar(key: string) {
		const { category } = this.#written;
		const suggested = this.category === category && category !== this.start.category;
		if (key !== this.#pillar && suggested) this.category = this.categoryName = '';
		this.#pillar = key;
	}

	/** Whether the user typed or picked what the field holds. */
	isUsers(field: keyof ExpenseValues): boolean {
		const now = this[field];
		return !!String(now ?? '').trim() && now !== this.#written[field];
	}

	/** Writes a scan's value over an empty field or one of its own, never over the user's. */
	write(field: keyof ExpenseValues, value: string) {
		if (this.isUsers(field)) return;
		this[field] = this.#written[field] = value;
	}
}

/** A note is a warning only while it asks for an amount. */
export const amountNoteClass = ({ amount }: ExpenseFields) =>
	amount ? 'text-sm text-muted-foreground' : 'text-sm text-danger';
