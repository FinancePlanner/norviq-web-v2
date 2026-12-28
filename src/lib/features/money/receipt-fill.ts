import { t } from '#lib/i18n/context.svelte.js';
import type { ExpenseFields } from './expenses/expense-fields.svelte.js';
import type { ReceiptDraft, ReceiptSuggestion } from './expenses/types.js';
import { localToday } from './local-today.js';
import { resolvePillars } from './pillars.js';
import { receiptNotes } from './receipt-notes.js';

/** What a form knows when a scan answers. */
export interface ReceiptContext {
	/** The budget's currency: null without a budget, undefined when it could not be looked up. */
	currency: string | null | undefined;
	/** The categories the form offers. Without a picker, the suggestion's own name is shown. */
	categories?: { id: string }[];
}

/** Writes what a scan read into a form's fields. */
export function fillFromReceipt(
	fields: ExpenseFields,
	draft: ReceiptDraft,
	suggestion: ReceiptSuggestion | undefined,
	{ currency, categories }: ReceiptContext
) {
	fields.receipt = draft;
	if (draft.merchant) fields.title = draft.merchant;
	else if (!fields.title)
		fields.title = draft.taxId ? `${t('Receipt')} · ${draft.taxId}` : t('Receipt');
	// Left empty, the server would save the expense on the 1st of the month.
	fields.date = draft.date || localToday();

	const notes = receiptNotes(draft);
	if (!fields.notes.trim() || fields.notes === fields.scannedNotes) fields.notes = notes;
	fields.scannedNotes = notes;

	fillAmount(fields, draft, currency);
	applySuggestion(fields, suggestion, categories);
}

const code = (currency: string | null | undefined) => (currency ?? '').trim().toUpperCase();

// Expenses have no currency of their own: a number saved here is in the budget's
// currency, so a total in another one is never filled in.
function fillAmount(
	fields: ExpenseFields,
	draft: ReceiptDraft,
	currency: ReceiptContext['currency']
) {
	const receipt = code(draft.currency);
	const budget = code(currency);
	fields.amountNote = '';
	if (receipt && currency === undefined)
		fields.amountNote = t(
			'This receipt is in %@. We couldn’t check your budget’s currency, so enter the amount yourself.',
			receipt
		);
	else if (receipt && budget && receipt !== budget)
		fields.amountNote = t('This receipt is in %@. Enter the amount in %@.', receipt, budget);
	if (fields.amountNote) fields.amount = '';
	else if (typeof draft.total === 'number') fields.amount = draft.total.toFixed(2);
}

function applySuggestion(
	fields: ExpenseFields,
	suggestion: ReceiptSuggestion | undefined,
	categories: ReceiptContext['categories']
) {
	fields.suggestCategory();
	if (!suggestion || !resolvePillars().some((p) => p.key === suggestion.pillar)) return;
	fields.pillar = suggestion.pillar;
	const { categoryId, categoryName } = suggestion;
	// Never one that the form cannot show.
	const shown = categories ? categories.some((c) => c.id === categoryId) : !!categoryName;
	if (categoryId && shown) fields.suggestCategory(categoryId, categoryName);
}
