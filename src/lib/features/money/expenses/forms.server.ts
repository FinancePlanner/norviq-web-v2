import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { apiJSON } from '#lib/server/api.js';
import { formatFloat } from '#lib/format.js';
import {
	BUDGET_PILLARS,
	normalizeShares,
	resolvePillarKey,
	resolvePillar,
	sortPillars
} from '../pillars.js';
import {
	categoryURL,
	expensesPlannerURL,
	isISODate,
	monthQueryString,
	monthStartDate,
	parseExpensesMonth,
	type Month
} from './month.js';
import { currencyOptions, isCurrencyCode } from './currencies.server.js';
import {
	budgetCurrency,
	formatSharePercent,
	getLatestSnapshot,
	getMonthBudget,
	getPartner,
	getSnapshot,
	listCategories,
	listRecurring,
	mapCategoryOptions,
	parseFloatStrict,
	parsePositiveFloat
} from './planner.server.js';
import { isPercentageOfIncome, updatedPlanItem } from './plan-item-update.js';
import type { BudgetPlanItem, BudgetSnapshot } from './types.js';
import type * as VM from './vm.js';
import { formValue } from '#lib/form-value.js';

// Ports of the modal form handlers: expenses.go (record, salary, partner,
// delete), expenses_plan_item.go, expenses_category.go, expenses_recurring.go.
// Each submit answers like the Go htmx handler: a redirect (HX-Redirect) on
// success, or the panel again with an error (`fail(400, { vm })`).

const field = (fd: FormData, name: string) => formValue(fd, name).trim();
const rawField = (fd: FormData, name: string) => formValue(fd, name);
const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
export const isUUID = (v: string) => UUID_RE.test(v.trim());

/** Pre-fill from the household default; the split mode stays the user's choice. */
export async function partnerDefaults(event: RequestEvent) {
	const partner = await getPartner(event);
	return {
		hasPartner: !!partner?.displayName?.trim(),
		share:
			partner?.defaultUserSharePercent != null
				? formatSharePercent(partner.defaultUserSharePercent)
				: null
	};
}

/** `share` is the one to keep when the form has none that can be read. 0 is one: the partner pays. */
export function parseSplit(
	fd: FormData,
	share = 100
): { mode: 'personal' | 'shared'; share: number } {
	const mode = field(fd, 'split_mode').toLowerCase() === 'shared' ? 'shared' : 'personal';
	const v = parseFloatStrict(field(fd, 'user_share_percent').replaceAll(',', '.'));
	return { mode, share: v !== null && v >= 0 && v <= 100 ? v : share };
}

// ---------- record expense ----------

export async function loadRecordExpenseFormVM(
	event: RequestEvent,
	monthQuery: string,
	recurringID: string
): Promise<VM.RecordExpenseFormVM> {
	const [categories, partner, budget] = await Promise.all([
		listCategories(event),
		partnerDefaults(event),
		getMonthBudget(event, parseExpensesMonth(monthQuery))
	]);
	const vm: VM.RecordExpenseFormVM = {
		monthQuery: monthQuery.trim(),
		title: '',
		amount: '',
		pillar: BUDGET_PILLARS[0].key,
		categories: mapCategoryOptions(categories),
		selectedCategory: '',
		notes: '',
		splitMode: 'personal',
		userSharePercent: partner.share ?? '100',
		hasPartner: partner.hasPartner,
		budget,
		error: ''
	};
	const rid = recurringID.trim();
	if (!rid) return vm;
	const item = (await listRecurring(event)).find((t) => t.id === rid);
	if (item) {
		vm.title = item.title;
		vm.amount = formatFloat(item.amount, 2);
		vm.pillar = item.pillar;
		vm.splitMode = item.splitMode;
		vm.userSharePercent = formatSharePercent(item.userSharePercent);
		if (item.categoryId) vm.selectedCategory = item.categoryId;
	}
	return vm;
}

/** The scan's provenance from the receipt_* fields; undefined when the expense was not scanned. */
export function receiptMetadataFromForm(fd: FormData) {
	const source = field(fd, 'receipt_source');
	if (source !== 'qr' && source !== 'ocr') return undefined;
	const meta: Record<string, unknown> = { source };
	const merchant = field(fd, 'receipt_merchant');
	if (merchant) meta.merchant = merchant;
	const taxId = field(fd, 'receipt_tax_id');
	if (taxId) meta.taxIdentifier = taxId;
	const currency = field(fd, 'receipt_currency');
	if (currency) meta.currency = currency;
	// Any parseable number, including 0.
	const total = parseFloatStrict(field(fd, 'receipt_total').replaceAll(',', '.'));
	if (total !== null) meta.total = total;
	const vatTotal = parseFloatStrict(field(fd, 'receipt_vat_total').replaceAll(',', '.'));
	if (vatTotal !== null) meta.vatTotal = vatTotal;
	const issued = field(fd, 'receipt_issued_on');
	if (issued && isISODate(issued)) meta.issuedOn = issued;
	return meta;
}

/** The notes field. A browser posts its line breaks as CRLF; every client stores LF. */
export const notesFromForm = (fd: FormData) => field(fd, 'notes').replaceAll('\r\n', '\n');

export async function submitRecordExpense(event: RequestEvent) {
	const fd = await event.request.formData();
	const monthQuery = field(fd, 'month');
	const renderError = async (msg: string) => {
		const vm = await loadRecordExpenseFormVM(event, monthQuery, '');
		vm.title = field(fd, 'title');
		vm.amount = field(fd, 'amount');
		if (field(fd, 'pillar')) vm.pillar = field(fd, 'pillar');
		vm.selectedCategory = field(fd, 'category_id');
		vm.notes = notesFromForm(fd);
		if (field(fd, 'split_mode')) vm.splitMode = field(fd, 'split_mode');
		if (field(fd, 'user_share_percent')) vm.userSharePercent = field(fd, 'user_share_percent');
		vm.error = msg;
		return fail(400, { vm });
	};

	const title = field(fd, 'title');
	if (!title) return renderError('Enter a title for this expense.');
	const amount = parsePositiveFloat(field(fd, 'amount'));
	if (amount === null) return renderError('Enter a valid amount.');
	const pillar = resolvePillarKey(field(fd, 'pillar'))?.key ?? 'fundamentals';

	const month = parseExpensesMonth(monthQuery);
	let occurredOn = monthStartDate(month);
	const occurredRaw = field(fd, 'occurred_on');
	if (occurredRaw && isISODate(occurredRaw)) occurredOn = occurredRaw;

	const split = parseSplit(fd);
	const body: Record<string, unknown> = {
		title,
		amount,
		pillar,
		occurredOn,
		splitMode: split.mode,
		// A personal expense is always 100% the owner's.
		userSharePercent: split.mode === 'personal' ? 100 : split.share
	};
	const categoryID = field(fd, 'category_id');
	if (categoryID && isUUID(categoryID)) body.categoryId = categoryID;
	const receipt = receiptMetadataFromForm(fd);
	if (receipt) body.receiptMetadata = receipt;
	const notes = notesFromForm(fd);
	if (notes) body.notes = notes;

	try {
		await apiJSON(event, 'POST', '/v1/expenses', body);
	} catch (err) {
		console.warn('create expense', err);
		return renderError('Could not save expense. Try again.');
	}
	redirect(303, expensesPlannerURL(month));
}

// ---------- salary ----------

/**
 * The pillars of the salary form: one for each of the server's keys, spelled as
 * the server spells it, and the built-in ones it has no share for.
 */
function shareDefs(keys: string[]) {
	const defs = keys.map((key) => ({ ...resolvePillar(key), key }));
	const has = new Set(keys.filter((k) => k.trim()).map((k) => resolvePillar(k).key));
	defs.push(...BUDGET_PILLARS.filter((p) => !has.has(p.key)));
	sortPillars(defs);
	return defs.map(({ key, label, hint }) => ({ key, label, hint }));
}

/** A fraction of net salary as the percentage a field shows: 0.333 is "33.3". */
const shareText = (fraction: number) => String(Number((fraction * 100).toFixed(10)));

/** A share field's number, null when it is empty. */
const shareNumber = (text: string) =>
	text.trim() === '' ? null : Number(text.trim().replace(',', '.'));

function salaryShareFields(
	shares: Record<string, number> | null | undefined
): VM.SalaryFormVM['shares'] {
	const normalized = normalizeShares(shares) ?? {};
	return shareDefs(Object.keys(normalized).filter((k) => k.trim())).map((p) => {
		const text = Object.hasOwn(normalized, p.key) ? shareText(normalized[p.key]) : '';
		return { ...p, value: text, stored: text };
	});
}

/**
 * The month's budget and the currency it is in: its own, else what the server
 * gives a new one, which is the latest budget's. Null when the lookup fails.
 */
async function lookUpBudget(event: RequestEvent, month: Month) {
	try {
		const snap = await getSnapshot(event, month);
		const currencyOf = snap ?? (await getLatestSnapshot(event));
		return { snap, currency: budgetCurrency(currencyOf).toUpperCase() };
	} catch {
		return null;
	}
}

/** An amount field's number, so that "3000" and "3000.00" are the same. */
const toAmount = (text: string | null) => parsePositiveFloat((text ?? '').trim());

/** Whether the budget already is what a save would make it, as after a lost answer. */
function isSaved(snap: BudgetSnapshot, salary: number, shares: Record<string, number>) {
	const stored = normalizeShares(snap.targetShares) ?? {};
	// The same pillars too: no share and a share of zero are not the same.
	return (
		snap.netSalary === salary &&
		Object.keys(stored).length === Object.keys(shares).length &&
		Object.keys(shares).every(
			(k) => Object.hasOwn(stored, k) && Math.abs(stored[k] - shares[k]) < 1e-9
		)
	);
}

export async function loadSalaryFormVM(
	event: RequestEvent,
	monthRaw: string | null
): Promise<VM.SalaryFormVM> {
	const month = parseExpensesMonth(monthRaw);
	const vm: VM.SalaryFormVM = {
		monthQuery: monthQueryString(month),
		snapshotID: '',
		salary: '',
		storedSalary: '',
		shares: salaryShareFields(null),
		currency: '',
		storedCurrency: '',
		currencies: [],
		error: ''
	};
	const budget = await lookUpBudget(event, month);
	if (!budget) return vm;
	const { snap } = budget;
	vm.currency = vm.storedCurrency = budget.currency;
	vm.currencies = currencyOptions(event.locals.locale, vm.currency);
	if (!snap) return vm;
	vm.snapshotID = snap.id;
	vm.salary = vm.storedSalary = formatFloat(snap.netSalary, 2);
	vm.shares = salaryShareFields(snap.targetShares);
	return vm;
}

export async function submitSalary(event: RequestEvent) {
	const fd = await event.request.formData();
	// Absent when the form could not offer a currency.
	const currency = fd.has('currency') ? field(fd, 'currency') : null;
	const storedCurrency = field(fd, 'currency_stored');
	const monthQuery = field(fd, 'month');
	const snapshotID = field(fd, 'snapshot_id');
	const month = parseExpensesMonth(monthQuery);
	// The salary the form was filled with. A page from before this field posts
	// none, also after its answer: it cannot render it. So such a page is told
	// once through the month, written as a date, and then saves. Such pages are
	// gone soon after the release: remove `told` and the null case then.
	const storedSalary = fd.has('salary_stored') ? field(fd, 'salary_stored') : null;
	const told = storedSalary === null && monthQuery === monthStartDate(month);
	// The shares the form was filled with, '' for a pillar without one. A page from
	// before these fields posts none: its shares are not compared.
	// Each pillar once, and none without a name.
	const postedKeys = (prefix: string) => [
		...new Set(
			[...fd.keys()]
				.filter((k) => k.startsWith(prefix))
				.map((k) => k.slice(prefix.length))
				.filter((k) => k.trim())
		)
	];
	const shareKeys = postedKeys('share_');
	const storedKeys = postedKeys('stored_share_');
	const shownShare = (key: string) => (storedKeys.length ? field(fd, 'stored_share_' + key) : null);
	const untouched = (key: string) => {
		const shown = shownShare(key);
		return shown !== null && shareNumber(field(fd, 'share_' + key)) === shareNumber(shown);
	};
	const posted = {
		shares: shareDefs(shareKeys).map((p) => ({
			...p,
			value: rawField(fd, 'share_' + p.key),
			stored: shownShare(p.key)
		})),
		monthQuery: told ? monthStartDate(month) : monthQueryString(month),
		snapshotID,
		salary: rawField(fd, 'net_salary'),
		storedSalary,
		storedCurrency,
		currency
	};
	// The form again, with what was typed. It looks nothing up: the budget it
	// shows stays the posted one, which the next save compares.
	const renderError = (msg: string, shown = posted) => {
		const codes = [shown.storedCurrency, shown.currency ?? ''].filter(isCurrencyCode);
		const chosen = isCurrencyCode(shown.currency ?? '') ? shown.currency! : shown.storedCurrency;
		const vm: VM.SalaryFormVM = {
			monthQuery: shown.monthQuery,
			snapshotID: shown.snapshotID,
			salary: shown.salary,
			storedSalary: shown.storedSalary,
			shares: shown.shares,
			currency: chosen,
			storedCurrency: shown.storedCurrency,
			currencies: codes.length ? currencyOptions(event.locals.locale, ...codes) : [],
			error: msg
		};
		return fail(400, { vm });
	};
	if (currency !== null && !isCurrencyCode(currency))
		return renderError('Choose a valid currency.');
	const salary = parsePositiveFloat(field(fd, 'net_salary'));
	if (salary === null) return renderError('Enter a valid monthly net salary.');

	// No prototype: a pillar named "__proto__" is sent like any other it counts.
	const shares: Record<string, number> = Object.create(null);
	let total = 0;
	for (const key of shareKeys) {
		const raw = field(fd, 'share_' + key);
		if (!raw) continue;
		// An untouched share is the server's, which may be zero.
		const v = untouched(key) ? shareNumber(raw) : parseFloatStrict(raw.replaceAll(',', '.'));
		// A typed 0 is a share of zero; an empty field is no share.
		if (v === null || !Number.isFinite(v) || v < 0)
			return renderError('Enter valid percentage splits for each pillar.');
		shares[key] = v;
		total += v;
	}
	if (Object.keys(shares).length === 0) return renderError('Set at least one budget pillar split.');
	if (total < 99.9 || total > 100.1) return renderError('Pillar splits should add up to 100%.');
	// The form collects percentages; targetShares is a fraction of net salary.
	for (const k of Object.keys(shares)) shares[k] = shares[k] / 100;

	// Look again before writing: the POST replaces a month's budget, and another
	// device may have made or changed one since the form was shown.
	const failure = snapshotID
		? 'Could not update salary and targets.'
		: 'Could not save salary and targets.';
	const budget = await lookUpBudget(event, month);
	if (!budget) return renderError(failure);
	const freshID = budget.snap?.id ?? '';
	const freshSalary = budget.snap ? formatFloat(budget.snap.netSalary, 2) : '';
	// A blank key on the server is no pillar either: no form could post it back.
	const serverShares = Object.fromEntries(
		Object.entries(normalizeShares(budget.snap?.targetShares) ?? {}).filter(([k]) => k.trim())
	);
	const freshShare = (key: string) =>
		Object.hasOwn(serverShares, key) ? shareText(serverShares[key]) : '';
	// A page that says nothing of what it showed is still told of a pillar it did not.
	const sharesChanged = storedKeys.length
		? [...storedKeys, ...Object.keys(serverShares)].some(
				(k) => shareNumber(shownShare(k) ?? '') !== shareNumber(freshShare(k))
			)
		: Object.keys(serverShares).some((k) => !shareKeys.includes(k));
	// No posted currency means the user was shown none.
	const changed =
		currency === null ||
		freshID !== snapshotID ||
		budget.currency !== storedCurrency ||
		(!told && (storedSalary === null || toAmount(freshSalary) !== toAmount(storedSalary))) ||
		sharesChanged;
	const saved =
		changed &&
		budget.snap !== null &&
		currency === budget.currency &&
		isSaved(budget.snap, salary, shares);
	if (changed && !saved) {
		const typed = storedSalary !== null && toAmount(posted.salary) !== toAmount(storedSalary);
		// The shares are one set: the user's if any was touched, else the server's.
		const theirs = storedKeys.length === 0 || shareKeys.some((k) => !untouched(k));
		const merged = shareDefs([...new Set([...shareKeys, ...Object.keys(serverShares)])]).map(
			(p) => {
				const mine = rawField(fd, 'share_' + p.key);
				// A pillar without a share, then and now, takes the server's.
				const keep = shareKeys.includes(p.key) && !(!mine.trim() && shownShare(p.key) === '');
				return { ...p, value: keep ? mine : freshShare(p.key), stored: freshShare(p.key) };
			}
		);
		return renderError(
			'This month’s budget was changed elsewhere. Check the values, then save again.',
			{
				shares: theirs ? merged : salaryShareFields(budget.snap?.targetShares),
				monthQuery: storedSalary === null ? monthStartDate(month) : posted.monthQuery,
				snapshotID: freshID,
				// What the user typed or chose stays; the rest follows the server.
				salary: typed || (!budget.snap && storedSalary === null) ? posted.salary : freshSalary,
				storedSalary: freshSalary,
				storedCurrency: budget.currency,
				currency: currency !== null && currency !== storedCurrency ? currency : budget.currency
			}
		);
	}

	// An untouched share goes back exactly as the server has it.
	for (const k of Object.keys(shares)) {
		if (untouched(k) && Object.hasOwn(serverShares, k)) shares[k] = serverShares[k];
	}

	const body: Record<string, unknown> = {
		monthStart: monthStartDate(month),
		netSalary: salary,
		targetShares: Object.fromEntries(Object.entries(shares))
	};
	// A new budget always says its currency; an existing one only when it was
	// changed, so that an untouched form cannot undo a change from another device.
	if (!snapshotID || currency !== storedCurrency) body.currencyCode = currency;
	if (saved) {
		// Nothing left to write.
	} else if (snapshotID) {
		if (!isUUID(snapshotID)) return renderError('Invalid budget snapshot.');
		try {
			await apiJSON(event, 'PATCH', `/v1/budget/snapshots/${snapshotID}`, body);
		} catch {
			return renderError(failure);
		}
	} else {
		try {
			await apiJSON(event, 'POST', '/v1/budget/snapshots', body);
		} catch {
			return renderError(failure);
		}
	}
	// session.NoteGuidedAction(..., "set_budget")
	if (event.locals.session.get('guidedStartStep') === 'set_budget') {
		await event.locals.session.set('guidedStartStepActed', true);
	}
	redirect(303, expensesPlannerURL(month));
}

// ---------- partner ----------

export async function loadPartnerFormVM(event: RequestEvent): Promise<VM.PartnerFormVM> {
	const vm: VM.PartnerFormVM = { displayName: '', defaultSharePercent: '', error: '' };
	const partner = await getPartner(event);
	if (partner) {
		if (partner.displayName != null) vm.displayName = partner.displayName.trim();
		if (partner.defaultUserSharePercent != null)
			vm.defaultSharePercent = formatSharePercent(partner.defaultUserSharePercent);
	}
	return vm;
}

export async function submitPartner(event: RequestEvent) {
	const fd = await event.request.formData();
	const renderError = (msg: string) =>
		fail(400, {
			vm: {
				error: msg,
				displayName: rawField(fd, 'display_name'),
				defaultSharePercent: rawField(fd, 'default_share_percent')
			}
		});
	const name = field(fd, 'display_name');
	// Blank clears the household default (nil ≠ 0); outside 0–100 is rejected.
	const rawShare = field(fd, 'default_share_percent');
	let defaultShare: number | undefined;
	if (rawShare) {
		const v = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(rawShare) ? Number(rawShare) : NaN;
		if (!Number.isFinite(v) || v < 0 || v > 100)
			return renderError('Default share must be a whole number between 0 and 100.');
		defaultShare = v;
	}
	const body: Record<string, unknown> = { displayName: name };
	if (defaultShare !== undefined) body.defaultUserSharePercent = defaultShare;
	try {
		await apiJSON(event, 'PUT', '/v1/expenses/partner', body);
	} catch {
		return renderError('Could not save partner profile.');
	}
	redirect(303, '/expenses');
}

// ---------- plan items ----------

export async function loadPlanItemFormVM(
	event: RequestEvent,
	monthRaw: string | null,
	itemID: string
): Promise<VM.PlanItemFormVM> {
	const month = parseExpensesMonth(monthRaw);
	const vm: VM.PlanItemFormVM = {
		monthQuery: monthQueryString(month),
		snapshotID: '',
		itemID: '',
		title: '',
		plannedAmount: '',
		pillar: BUDGET_PILLARS[0].key,
		splitMode: 'personal',
		userSharePercent: '100',
		hasPartner: false,
		isEdit: false,
		error: ''
	};
	const [partner, snap] = await Promise.all([
		partnerDefaults(event),
		getSnapshot(event, month).catch(() => null)
	]);
	vm.hasPartner = partner.hasPartner;
	if (partner.share !== null) vm.userSharePercent = partner.share;
	if (snap) vm.snapshotID = snap.id;

	const id = itemID.trim();
	if (!id) return vm;
	vm.isEdit = true;
	vm.itemID = id;
	let items: BudgetPlanItem[];
	try {
		items = await apiJSON<BudgetPlanItem[]>(event, 'GET', '/v1/budget/items');
	} catch {
		vm.error = 'Could not load plan item.';
		return vm;
	}
	if (!isUUID(id)) {
		vm.error = 'Invalid plan item.';
		return vm;
	}
	const item = items.find((i) => i.id.toLowerCase() === id.toLowerCase());
	if (!item) {
		vm.error = 'Plan item not found.';
		return vm;
	}
	vm.title = item.title;
	vm.plannedAmount = formatFloat(item.plannedAmount, 2);
	vm.pillar = item.pillar;
	vm.splitMode = item.splitMode;
	vm.userSharePercent = formatFloat(item.userSharePercent, 0);
	vm.snapshotID = item.snapshotId;
	return vm;
}

/** ensurePlannerSnapshot: the month's snapshot, created with default shares when missing. */
async function ensurePlannerSnapshot(event: RequestEvent, month: Month): Promise<string> {
	// A failed lookup must not count as "none": the POST replaces the budget.
	const existing = await getSnapshot(event, month);
	if (existing) return existing.id;
	const created = await apiJSON<BudgetSnapshot>(event, 'POST', '/v1/budget/snapshots', {
		monthStart: monthStartDate(month),
		netSalary: 0,
		targetShares: Object.fromEntries(BUDGET_PILLARS.map((p) => [p.key, p.defaultShare]))
	});
	return created.id;
}

/** The net salary of the budget an item belongs to, which may not be the month on screen. */
export async function snapshotNetSalary(event: RequestEvent, snapshotID: string): Promise<number> {
	const all = await apiJSON<BudgetSnapshot[]>(event, 'GET', '/v1/budget/snapshots');
	const own = all.find((s) => s.id.toLowerCase() === snapshotID.toLowerCase());
	if (!own) throw new Error('the budget of this plan item was not found');
	return own.netSalary;
}

export async function submitPlanItem(event: RequestEvent, itemID: string) {
	const fd = await event.request.formData();
	const renderError = async (msg: string) => {
		const vm = await loadPlanItemFormVM(event, rawField(fd, 'month'), itemID);
		vm.error = msg;
		if (field(fd, 'title')) vm.title = field(fd, 'title');
		if (field(fd, 'planned_amount')) vm.plannedAmount = field(fd, 'planned_amount');
		if (field(fd, 'pillar')) vm.pillar = field(fd, 'pillar');
		if (field(fd, 'split_mode')) vm.splitMode = field(fd, 'split_mode');
		if (field(fd, 'user_share_percent')) vm.userSharePercent = field(fd, 'user_share_percent');
		return fail(400, { vm });
	};
	const month = parseExpensesMonth(field(fd, 'month'));

	// buildPlanItemRequest
	const title = field(fd, 'title');
	if (!title) return renderError('Enter a title for this plan item.');
	const amount = parsePositiveFloat(field(fd, 'planned_amount'));
	if (amount === null) return renderError('Enter a valid planned amount.');
	const pillar = resolvePillarKey(field(fd, 'pillar'))?.key;

	if (itemID) {
		if (!isUUID(itemID)) return renderError('Invalid plan item.');
		try {
			// The form does not show every field, and the backend clears the ones it is not sent.
			const items = await apiJSON<BudgetPlanItem[]>(event, 'GET', '/v1/budget/items');
			const item = items.find((i) => i.id.toLowerCase() === itemID.toLowerCase());
			if (!item) return await renderError('Plan item not found.');
			const split = parseSplit(fd, item.userSharePercent);
			const edit = {
				title,
				plannedAmount: amount,
				pillar: pillar ?? item.pillar,
				// Without a partner the form has no split fields: the item's split stays.
				splitMode: field(fd, 'split_mode') ? split.mode : item.splitMode,
				userSharePercent: split.share
			};
			const netSalary = isPercentageOfIncome(item)
				? await snapshotNetSalary(event, item.snapshotId)
				: null;
			await apiJSON(
				event,
				'PATCH',
				`/v1/budget/items/${itemID}`,
				updatedPlanItem(item, edit, netSalary)
			);
		} catch {
			return renderError('Could not update plan item.');
		}
	} else {
		const split = parseSplit(fd);
		try {
			let snapshotID = field(fd, 'snapshot_id');
			if (!isUUID(snapshotID)) snapshotID = await ensurePlannerSnapshot(event, month);
			await apiJSON(event, 'POST', '/v1/budget/items', {
				snapshotId: snapshotID,
				title,
				plannedAmount: amount,
				pillar: pillar ?? BUDGET_PILLARS[0].key,
				splitMode: split.mode,
				userSharePercent: split.share
			});
		} catch {
			return renderError('Could not save plan item.');
		}
	}
	redirect(303, expensesPlannerURL(month));
}

export async function deletePlanItem(event: RequestEvent, itemID: string) {
	if (!isUUID(itemID)) return fail(400, { message: 'Invalid plan item' });
	try {
		await apiJSON(event, 'DELETE', `/v1/budget/items/${itemID}`);
	} catch {
		return fail(502, { message: 'Could not delete plan item' });
	}
	redirect(303, expensesPlannerURL(parseExpensesMonth(event.url.searchParams.get('month'))));
}

// ---------- category labels ----------

export async function submitCategory(event: RequestEvent) {
	const fd = await event.request.formData();
	const renderError = (msg: string) =>
		fail(400, {
			vm: {
				monthQuery: field(fd, 'month'),
				name: field(fd, 'name'),
				pillar: field(fd, 'pillar'),
				error: msg
			} satisfies VM.CategoryFormVM
		});
	const monthQuery = field(fd, 'month');
	const name = field(fd, 'name');
	const pillar = field(fd, 'pillar');
	if (!name) return renderError('Enter a category name.');
	const body: Record<string, unknown> = { name };
	if (pillar) {
		const def = resolvePillarKey(pillar);
		if (def) body.pillar = def.key;
	}
	try {
		await apiJSON(event, 'POST', '/v1/expenses/categories', body);
	} catch {
		return renderError('Could not save category.');
	}
	redirect(303, expensesPlannerURL(parseExpensesMonth(monthQuery)));
}

// ---------- recurring templates ----------

export async function loadRecurringTemplateFormVM(
	event: RequestEvent,
	monthRaw: string | null,
	templateID: string
): Promise<VM.RecurringTemplateFormVM> {
	const [categories, partner] = await Promise.all([listCategories(event), partnerDefaults(event)]);
	const vm: VM.RecurringTemplateFormVM = {
		monthQuery: monthQueryString(parseExpensesMonth(monthRaw)),
		templateID: '',
		title: '',
		amount: '',
		pillar: BUDGET_PILLARS[0].key,
		frequency: 'monthly',
		categoryID: '',
		splitMode: 'personal',
		userSharePercent: partner.share ?? '100',
		categories: mapCategoryOptions(categories),
		hasPartner: partner.hasPartner,
		isEdit: false,
		error: ''
	};
	const id = templateID.trim();
	if (!id) return vm;
	vm.isEdit = true;
	vm.templateID = id;
	const item = (await listRecurring(event)).find((t) => t.id === id);
	if (!item) {
		vm.error = 'Recurring template not found.';
		return vm;
	}
	vm.title = item.title;
	vm.amount = formatFloat(item.amount, 2);
	vm.pillar = item.pillar;
	vm.frequency = item.frequency;
	vm.splitMode = item.splitMode;
	vm.userSharePercent = formatFloat(item.userSharePercent, 0);
	if (item.categoryId) vm.categoryID = item.categoryId;
	return vm;
}

export async function submitRecurring(event: RequestEvent, templateID: string) {
	const fd = await event.request.formData();
	const renderError = async (msg: string) => {
		const vm = await loadRecurringTemplateFormVM(event, rawField(fd, 'month'), templateID);
		vm.error = msg;
		for (const [key, name] of [
			['title', 'title'],
			['amount', 'amount'],
			['pillar', 'pillar'],
			['frequency', 'frequency'],
			['categoryID', 'category_id'],
			['splitMode', 'split_mode'],
			['userSharePercent', 'user_share_percent']
		] as const) {
			if (field(fd, name)) vm[key] = field(fd, name);
		}
		return fail(400, { vm });
	};
	const monthQuery = field(fd, 'month');
	const title = field(fd, 'title');
	if (!title) return renderError('Enter a title for this recurring expense.');
	const amount = parsePositiveFloat(field(fd, 'amount'));
	if (amount === null) return renderError('Enter a valid amount.');
	const pillar = resolvePillarKey(field(fd, 'pillar'))?.key ?? BUDGET_PILLARS[0].key;
	const frequency = field(fd, 'frequency').toLowerCase() === 'weekly' ? 'weekly' : 'monthly';
	const split = parseSplit(fd);
	const body: Record<string, unknown> = {
		title,
		amount,
		pillar,
		frequency,
		splitMode: split.mode,
		userSharePercent: split.share
	};
	const categoryID = field(fd, 'category_id');
	if (categoryID && isUUID(categoryID)) body.categoryId = categoryID;

	if (!templateID) {
		try {
			await apiJSON(event, 'POST', '/v1/expenses/recurring', body);
		} catch {
			return renderError('Could not save recurring template.');
		}
	} else {
		if (!isUUID(templateID)) return renderError('Invalid recurring template.');
		try {
			await apiJSON(event, 'PATCH', `/v1/expenses/recurring/${templateID}`, body);
		} catch {
			return renderError('Could not update recurring template.');
		}
	}
	redirect(303, expensesPlannerURL(parseExpensesMonth(monthQuery)));
}

export async function deleteRecurring(event: RequestEvent, templateID: string) {
	if (!isUUID(templateID)) return fail(400, { message: 'Invalid recurring template' });
	try {
		await apiJSON(event, 'DELETE', `/v1/expenses/recurring/${templateID}`);
	} catch {
		return fail(502, { message: 'Could not delete recurring template' });
	}
	// Go re-rendered #expenses-recurring-body; the planner reload does the same.
	redirect(303, expensesPlannerURL(parseExpensesMonth(event.url.searchParams.get('month'))));
}

// ---------- DELETE /expenses/{id} ----------

export function expenseDeleteTarget(url: URL): string {
	const month = parseExpensesMonth(url.searchParams.get('month'));
	const def = resolvePillarKey(url.searchParams.get('pillar'));
	return def ? categoryURL(def.key, month) : expensesPlannerURL(month);
}
