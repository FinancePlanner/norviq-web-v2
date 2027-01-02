import { t } from '#lib/i18n/context.svelte.js';
import type { ExpenseFields } from './expenses/expense-fields.svelte.js';
import type { MonthBudget, ReceiptDraft, ReceiptSuggestion } from './expenses/types.js';
import { localToday } from './local-today.js';
import { resolvePillars } from './pillars.js';
import { receiptNotes } from './receipt-notes.js';

/** What a form knows when a scan answers. */
export interface ReceiptContext {
	/**
	 * The budget the expense will be saved in; null when it could not be looked up,
	 * undefined when there was nothing to look up (canCompare).
	 */
	budget: MonthBudget | null | undefined;
	/** The categories the form offers. Without a picker, the suggestion's own name is shown. */
	categories?: { id: string; pillarKey: string }[];
	/** The form said something about the currency that withdrawAmount has taken back since. */
	said?: boolean;
}

/**
 * Writes what a scan read into a form's fields. What an earlier scan wrote is
 * replaced or taken back; what the user typed or picked stays (ExpenseFields.write).
 */
export function fillFromReceipt(
	fields: ExpenseFields,
	draft: ReceiptDraft,
	suggestion: ReceiptSuggestion | undefined,
	{ budget, categories, said = false }: ReceiptContext
) {
	const { start } = fields;
	fields.receipt = draft;
	const unnamed = draft.taxId ? `${t('Receipt')} · ${draft.taxId}` : t('Receipt');
	fields.write('title', draft.merchant || start.title || unnamed);
	// Left empty, the server would save the expense on the 1st of the month.
	fields.write('date', receiptDate(draft));
	fields.write('notes', receiptNotes(draft) || start.notes);
	fillAmount(fields, draft, budget, said);
	applySuggestion(fields, suggestion, categories);
}

/** A misread date such as 2026-02-29 counts as none: a date input would stay empty. */
const receiptDate = ({ date }: ReceiptDraft) => (date && isRealDay(date) ? date : localToday());

function isRealDay(date: string): boolean {
	const time = Date.parse(`${date}T00:00:00Z`);
	return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date);
}

/** The form's month once the receipt is filled in: a date the user typed stays. */
export const receiptMonth = (fields: ExpenseFields, draft: ReceiptDraft) =>
	fields.isUsers('date') ? fields.month : receiptDate(draft).slice(0, 7);

/**
 * The date moved to a month whose budget is not known yet: takes back the total and what
 * was said about it, so neither can be saved or answered. An amount the user typed stays.
 * True when the form had something to say about the currency.
 */
export function withdrawAmount(fields: ExpenseFields): boolean {
	const said = !!(fields.amountNote || fields.budgetQuestion);
	fields.write('amount', '');
	fields.amountNote = '';
	fields.budgetQuestion = null;
	return said;
}

/** Compares the receipt with the budget of the new month. `said`: withdrawAmount's answer. */
export function compareAgain(
	fields: ExpenseFields,
	draft: ReceiptDraft,
	budget: MonthBudget | null,
	said: boolean
) {
	fillAmount(fields, draft, budget, said);
}

const code = (currency: string | null | undefined) => (currency ?? '').trim().toUpperCase();

// Expenses have no currency of their own: a number saved here is in the budget's
// currency, so a total in another one is never filled in.
function fillAmount(
	fields: ExpenseFields,
	draft: ReceiptDraft,
	budget: ReceiptContext['budget'],
	saidBefore: boolean
) {
	const said = saidBefore || !!(fields.amountNote || fields.budgetQuestion);
	const receipt = code(draft.currency);
	const own = code(budget?.currency);
	const total = draft.total?.toFixed(2) ?? fields.start.amount;
	fields.amountNote = '';
	fields.budgetQuestion = null;
	fields.budgetUnsure = false;
	fields.write('amount', !receipt || (budget && [receipt, ''].includes(own)) ? total : '');
	if (!receipt || budget === undefined) return;
	if (receipt === own) {
		if (said) noteTyped(fields, draft.total, own);
		return;
	}

	if (!budget) noteUnknown(fields, receipt);
	else if (!own) fields.amountNote = t('This receipt is in %@.', receipt);
	// USD is what the backend stores for a budget made without a currency, so it
	// may not be what the user budgets in.
	else if (own === 'USD' && /^[A-Z]{3}$/.test(receipt))
		fields.budgetQuestion = {
			month: budget.month,
			currency: receipt,
			total,
			latest: budget.latest
		};
	else noteMismatch(fields, receipt, own);
}

function noteMismatch(fields: ExpenseFields, receipt: string, own: string) {
	fields.amountNote = t('This receipt is in %@. Enter the amount in %@.', receipt, own);
}

/** An amount typed while another currency was asked for may not be in this one. */
function noteTyped(fields: ExpenseFields, total: unknown, own: string) {
	if (fields.isUsers('amount') && Number(fields.amount) !== Number(total))
		noteMismatch(fields, own, own);
}

function noteUnknown(fields: ExpenseFields, receipt: string) {
	fields.amountNote = t(
		'This receipt is in %@. We couldn’t check your budget’s currency, so enter the amount yourself.',
		receipt
	);
}

/** The answer to "Is your budget in EUR?": yes once the budget is changed, or no. */
export function answerBudgetQuestion(fields: ExpenseFields, yes: boolean) {
	const question = fields.budgetQuestion;
	if (!question) return;
	fields.budgetQuestion = null;
	if (yes) {
		fields.write('amount', question.total);
		noteTyped(fields, question.total, question.currency);
	} else if (fields.budgetUnsure) noteUnknown(fields, question.currency);
	else noteMismatch(fields, question.currency, 'USD');
}

function applySuggestion(
	fields: ExpenseFields,
	suggestion: ReceiptSuggestion | undefined,
	categories: ReceiptContext['categories']
) {
	const { start, pillar: before } = fields;
	const known = resolvePillars().some((p) => p.key === suggestion?.pillar);
	fields.write('pillar', (known && suggestion?.pillar) || start.pillar);

	const { pillar } = fields;
	const keyOf = (id: string) => categories?.find((c) => c.id === id)?.pillarKey;
	// A category without a pillar goes with all of them.
	const fits = (id: string) => [undefined, '', pillar].includes(keyOf(id));
	if (pillar !== before && !fits(fields.category)) fields.category = '';

	const { categoryId = '', categoryName = '' } = suggestion ?? {};
	// Never one that the form cannot show, or for a pillar the user did not want.
	const shown = categories ? keyOf(categoryId) !== undefined : !!categoryName;
	const suggested = shown && pillar === suggestion?.pillar ? categoryId : '';
	fields.write('category', suggested || (fits(start.category) ? start.category : ''));
	fields.categoryName = fields.category === suggested ? categoryName : '';
}
