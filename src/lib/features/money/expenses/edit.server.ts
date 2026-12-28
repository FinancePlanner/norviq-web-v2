import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { formatFloat } from '#lib/format.js';
import { formValue } from '#lib/form-value.js';
import { apiJSON } from '#lib/server/api.js';
import { resolvePillarKey } from '../pillars.js';
import {
	expenseDeleteTarget,
	isUUID,
	notesFromForm,
	parseSplit,
	partnerDefaults
} from './forms.server.js';
import { isISODate } from './month.js';
import {
	formatSharePercent,
	listCategories,
	mapCategoryOptions,
	parsePositiveFloat
} from './planner.server.js';
import type { ExpenseRow } from './types.js';
import type * as VM from './vm.js';

const MISSING = 'We couldn’t find this expense. It may have been changed or deleted.';

/**
 * The expense as it is now, null when it is not on that day. The backend has no
 * GET for one expense, so it is looked up among those of its day (`?on=`).
 */
async function findExpense(event: RequestEvent): Promise<ExpenseRow | null> {
	const id = (event.params.id ?? '').trim().toLowerCase();
	const on = event.url.searchParams.get('on') ?? '';
	if (!isUUID(id) || !isISODate(on)) return null;
	const rows = await apiJSON<ExpenseRow[]>(event, 'GET', '/v1/expenses', undefined, {
		query: { from: on, to: on, limit: 200 }
	});
	return rows.find((row) => row.id.toLowerCase() === id) ?? null;
}

const shownAmount = (row: ExpenseRow) => formatFloat(row.amount, 2);

export async function loadEditExpenseFormVM(event: RequestEvent): Promise<VM.EditExpenseFormVM> {
	const [row, categories, partner] = await Promise.all([
		findExpense(event).catch((err: unknown) => {
			console.warn('expense lookup failed', err);
			return undefined;
		}),
		listCategories(event),
		partnerDefaults(event)
	]);
	return {
		action: event.url.pathname + event.url.search,
		title: row?.title ?? '',
		amount: row ? shownAmount(row) : '',
		date: row?.occurredOn ?? '',
		pillar: row?.pillar ?? '',
		categories: mapCategoryOptions(categories),
		selectedCategory: row?.categoryId ?? '',
		notes: row?.notes ?? '',
		splitMode: row?.splitMode ?? 'personal',
		userSharePercent:
			row?.splitMode === 'shared' && row.userSharePercent != null
				? formatSharePercent(row.userSharePercent)
				: (partner.share ?? '100'),
		hasPartner: partner.hasPartner,
		missing: !row,
		error: row ? '' : row === null ? MISSING : 'Could not load this expense. Try again.'
	};
}

/**
 * The backend's PATCH replaces the whole expense: what it is not sent, it
 * empties. So everything the form does not show goes back as it was.
 */
function updateBody(fd: FormData, row: ExpenseRow, amount: number) {
	// The form shows two decimals and the stored amount may have more: not a change.
	const sameAmount = amount === Number(shownAmount(row));
	const body: Record<string, unknown> = {
		title: formValue(fd, 'title').trim(),
		amount: sameAmount ? row.amount : amount,
		pillar: resolvePillarKey(formValue(fd, 'pillar'))?.key ?? row.pillar,
		occurredOn: formValue(fd, 'occurred_on').trim(),
		splitMode: row.splitMode ?? 'personal',
		userSharePercent: row.userSharePercent ?? 100,
		// Sent empty too: a cleared note stays cleared.
		notes: notesFromForm(fd)
	};
	// Shown only to members with a partner.
	if (fd.has('split_mode')) {
		const { mode, share } = parseSplit(fd);
		body.splitMode = mode;
		body.userSharePercent = mode === 'personal' ? 100 : share;
	}
	// Not shown when the categories could not be loaded.
	const category = fd.has('category_id') ? formValue(fd, 'category_id').trim() : row.categoryId;
	if (category && isUUID(category)) body.categoryId = category;
	if (row.linkedPlanItemId) body.linkedPlanItemId = row.linkedPlanItemId;
	if (row.receiptMetadata) body.receiptMetadata = row.receiptMetadata;
	// The amount is the foreign amount times the rate, so a new one moves the
	// foreign amount at the same rate, as in the iOS app.
	const { foreignAmount, foreignCurrency, exchangeRate } = row;
	if (foreignAmount != null && exchangeRate) {
		body.foreignAmount = sameAmount ? foreignAmount : amount / exchangeRate;
		body.exchangeRate = exchangeRate;
		if (foreignCurrency) body.foreignCurrency = foreignCurrency;
	}
	return body;
}

export async function submitEditExpense(event: RequestEvent) {
	const fd = await event.request.formData();
	const text = (name: string) => formValue(fd, name).trim();
	const renderError = async (error: string) => {
		const vm = await loadEditExpenseFormVM(event);
		vm.title = text('title');
		vm.amount = text('amount');
		vm.date = text('occurred_on');
		vm.pillar = text('pillar');
		if (fd.has('category_id')) vm.selectedCategory = text('category_id');
		vm.notes = notesFromForm(fd);
		if (fd.has('split_mode')) vm.splitMode = text('split_mode');
		if (fd.has('user_share_percent')) vm.userSharePercent = text('user_share_percent');
		// What was typed stays on the page, even when the expense is gone.
		vm.missing = false;
		vm.error = error;
		return fail(400, { vm });
	};

	if (!text('title')) return renderError('Enter a title for this expense.');
	const amount = parsePositiveFloat(text('amount'));
	if (amount === null) return renderError('Enter a valid amount.');
	if (!isISODate(text('occurred_on'))) return renderError('Enter a valid date.');

	try {
		const row = await findExpense(event);
		if (!row) return await renderError(MISSING);
		await apiJSON(event, 'PATCH', `/v1/expenses/${row.id}`, updateBody(fd, row, amount));
	} catch (err) {
		console.warn('update expense', err);
		return renderError('Could not save expense. Try again.');
	}
	redirect(303, expenseDeleteTarget(event.url));
}
