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
	parseFloatStrict
} from './planner.server.js';
import type { ExpenseRow } from './types.js';
import type * as VM from './vm.js';

const MISSING = 'We couldn’t find this expense. It may have been changed or deleted.';

const dayAfter = (day: string, days: number) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * The expense as it is now, null when it is not on one of those days. The backend
 * has no GET for one expense, so it is looked up among those of its day (`?on=`),
 * with a day on each side: the backend compares dates with points in time.
 */
async function findExpense(
	event: RequestEvent,
	...otherDays: string[]
): Promise<ExpenseRow | null> {
	const id = (event.params.id ?? '').trim().toLowerCase();
	if (!isUUID(id)) return null;
	for (const day of new Set([event.url.searchParams.get('on') ?? '', ...otherDays])) {
		if (!isISODate(day)) continue;
		const rows = await apiJSON<ExpenseRow[]>(event, 'GET', '/v1/expenses', undefined, {
			query: { from: dayAfter(day, -1), to: dayAfter(day, 1), limit: 200 }
		});
		const row = rows.find((r) => r.id.toLowerCase() === id);
		if (row) return row;
	}
	return null;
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
		savedPillar: row?.pillar ?? '',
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
		const { mode, share } = parseSplit(fd, row.userSharePercent);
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
	const amount = parseFloatStrict(text('amount').replaceAll(',', '.'));
	if (amount === null) return renderError('Enter a valid amount.');
	if (!isISODate(text('occurred_on'))) return renderError('Enter a valid date.');

	try {
		// Also on the new day: an earlier try may have been saved, with its answer lost.
		const row = await findExpense(event, text('occurred_on'));
		if (!row) return await renderError(MISSING);
		// An imported expense can be 0 or less. It may stay so, but not become so.
		if (amount <= 0 && amount !== Number(shownAmount(row)))
			return await renderError('Enter a valid amount.');
		await apiJSON(event, 'PATCH', `/v1/expenses/${row.id}`, updateBody(fd, row, amount));
	} catch (err) {
		console.warn('update expense', err);
		return renderError('Could not save expense. Try again.');
	}
	redirect(303, expenseDeleteTarget(event.url));
}
