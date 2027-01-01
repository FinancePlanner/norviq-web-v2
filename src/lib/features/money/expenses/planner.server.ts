import type { RequestEvent } from '@sveltejs/kit';
import { APIError, apiFetch, apiJSON, isAPIError } from '#lib/server/api.js';
import { formatCurrency, formatFloat, formatWithCommas, goRound } from '#lib/format.js';
import { translator, type Locale } from '#lib/i18n/index.js';
import { intlLocale, money as formatMoney } from '#lib/money.js';
import {
	mergePillarKeys,
	normalizeShares,
	pillarLabel,
	pillarValue,
	resolvePillar,
	resolvePillars,
	shareOrDefault,
	type PillarMap
} from '../pillars.js';
import {
	addMonths,
	categoryURL,
	expensesPlannerURL,
	formatDateShort,
	monthDateRange,
	monthLabel,
	monthQueryString,
	parseExpensesMonth,
	type Month
} from './month.js';
import { shortDate } from '../category-page/month.js';
import type {
	BudgetDisciplineSummary,
	BudgetDriftDashboard,
	BudgetMonthSummary,
	BudgetPlanItem,
	BudgetReallocationEvent,
	BudgetSnapshot,
	BudgetTemplate,
	ExpenseCategory,
	ExpenseRow,
	FinancialGoal,
	HouseholdPartner,
	MonthBudget,
	PortfolioList,
	RecurringTemplate,
	ReportSuggestion,
	SpendToUnitsCapacity,
	TaxDashboard,
	TaxMoney
} from './types.js';
import type * as VM from './vm.js';

// Port of LoadPlannerViewModel (internal/handlers/expenses_data.go) and the
// small mapping helpers around it. Every backend call tolerates failure the
// way the Go errgroup did: a failed fetch leaves its section empty.

export const clampPercent = (v: number) => (v < 0 ? 0 : v > 100 ? 100 : v);

/** formatOptionalFloat: strconv.FormatFloat(v, 'f', -1, 64). */
export const formatOptionalFloat = (v: number | null | undefined) =>
	v == null ? '' : formatFloat(v, -1);

/** formatSharePercent */
export const formatSharePercent = (v: number) => formatFloat(v, -1);

/** handlers.parsePositiveFloat (onboarding.go): "," as decimal point, > 0. */
export function parsePositiveFloat(raw: string): number | null {
	const s = raw.replaceAll(',', '.');
	if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s.trim()) || s.trim() !== s) return null;
	const v = Number(s);
	return Number.isFinite(v) && v > 0 ? v : null;
}

/** strconv.ParseFloat: whole string must parse. */
export function parseFloatStrict(raw: string): number | null {
	if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(raw)) return null;
	const v = Number(raw);
	return Number.isFinite(v) ? v : null;
}

/**
 * An amount in a budget's currency. Without `signed` it is the size of the value
 * in full, for drift, whose percentage has the sign. With it, it looks as
 * formatCurrency prints it: with a minus sign, and millions as "$1.23M".
 */
export function formatBudgetCurrency(
	value: number,
	code: string,
	{ signed = false }: { signed?: boolean } = {}
): string {
	const upper = (code ?? '').toUpperCase();
	const symbol =
		({ USD: '$', EUR: '€', GBP: '£', JPY: '¥' } as Record<string, string>)[upper] || upper + ' ';
	if (signed) return formatCurrency(value).replace('$', () => symbol);
	const n = formatWithCommas(Math.abs(value));
	// Two decimals always, matching formatCurrency on the same page.
	return symbol + (n.includes('.') ? n : n + '.00');
}

function driftLevelLabel(level: string): string {
	if (level === 'green') return 'On target';
	if (level === 'yellow') return 'Watch';
	return 'Over threshold';
}

function optionalPercent(v: number | null | undefined): string {
	if (v == null) return 'Unbudgeted';
	return (v < 0 || Object.is(v, -0) ? '' : '+') + formatFloat(v, 1) + '%';
}

const optionalScore = (v: number | null | undefined) =>
	v == null ? '—' : formatFloat(v, 0) + '/100';

/** The currency of a budget, or of its drift. USD without one, and when it could not be read. */
export const budgetCurrency = (b: { currencyCode?: string } | null | undefined) =>
	b?.currencyCode?.trim() || 'USD';

/** Prints an amount of the month in its budget's currency, or with a dash when that is unknown. */
type Money = (value: number) => string;
/** The same for an amount that brings its own currency. */
type MoneyIn = (value: number, currency: string | null | undefined) => string;

/** A read that failed is not an empty one: the page says which of the two it was. */
type Loaded<T> = { ok: true; value: T } | { ok: false; err: unknown };

async function attempt<T>(label: string, p: Promise<T>): Promise<Loaded<T>> {
	try {
		return { ok: true, value: await p };
	} catch (err) {
		console.warn(label, err);
		return { ok: false, err };
	}
}

/**
 * The plan's reports of this month are used up. The same code without a limit, or
 * for another feature, is a part of a plan the person does not have.
 */
function reportsUsedUp(res: Loaded<unknown>): boolean {
	if (res.ok || !isAPIError(res.err) || res.err.status !== 403) return false;
	const body = res.err.body as { code?: string; feature?: string; limit?: number } | null;
	return (
		body?.code === 'upgrade_required' && body.feature === 'report_generations' && body.limit != null
	);
}

/** The month after the present one in UTC, which is how the backend counts reports. */
function nextReportMonth(): Month {
	const now = new Date();
	return addMonths({ year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }, 1);
}

/** An amount in whole cents: comparing or adding the sums themselves would show their last bits. */
const cents = (v: number) => goRound(v * 100);

/** What the page counts as planned and spent. `own` is the person's share of it, not the whole. */
interface MonthFigures {
	planned: number;
	spent: number;
	plans: PillarMap;
	actuals: PillarMap;
	own: boolean;
}

/** An answer without the person's shares counts in full. */
function reportFigures(r: BudgetMonthSummary, hasPartner: boolean): MonthFigures {
	if (r.myPlanned == null || r.myActual == null || !r.myPillarPlans || !r.myPillarActuals)
		return {
			planned: r.planned,
			spent: r.actual,
			plans: r.pillarPlans,
			actuals: r.pillarActuals,
			own: false
		};
	return {
		planned: r.myPlanned,
		spent: r.myActual,
		plans: r.myPillarPlans,
		actuals: r.myPillarActuals,
		own: hasPartner || r.myPlanned !== r.planned || r.myActual !== r.actual
	};
}

/** The spending of a month that has no report row: the backend reports on budgets only. */
function listedFigures(rows: ExpenseRow[], hasPartner: boolean): MonthFigures {
	const actuals: Record<string, number> = {};
	let spent = 0;
	let own = hasPartner;
	for (const row of rows) {
		const shared = row.splitMode === 'shared' && row.userSharePercent != null;
		const part = shared ? (row.amount * row.userSharePercent!) / 100 : row.amount;
		own ||= part !== row.amount;
		spent += part;
		actuals[row.pillar] = (actuals[row.pillar] ?? 0) + part;
	}
	return { planned: 0, spent, plans: null, actuals, own };
}

export function defaultPillarCards(
	month: Month,
	netSalary: number,
	targetShares: PillarMap,
	plans: PillarMap,
	actuals: PillarMap,
	money: Money,
	/** A pillar to have a card for even when nothing above names it. */
	wanted = ''
): VM.PillarCardVM[] {
	const shares = normalizeShares(targetShares);
	const defs = resolvePillars(...mergePillarKeys(shares, plans, actuals), wanted);
	return defs.map((p) => {
		const spent = cents(pillarValue(actuals, p.key));
		const target = cents(netSalary * shareOrDefault(shares, p));
		const hasTarget = target > 0;
		const known = hasTarget && !!actuals;
		return {
			key: p.key,
			label: p.label,
			hint: p.hint,
			colorVar: p.colorVar,
			isCustom: p.isCustom,
			targetCents: target,
			target: hasTarget ? money(target / 100) : '',
			planned: plans ? money(pillarValue(plans, p.key)) : '',
			spent: actuals ? money(spent / 100) : '',
			left: known ? money(Math.abs(target - spent) / 100) : '',
			overspent: known && spent > target,
			spentShare: known ? goRound((spent / target) * 100) : null,
			hasTarget,
			detailURL: categoryURL(p.key, month)
		};
	});
}

/** How many expenses the page lists, and so how many its search looks through. */
const LATEST = 12;

export function mapExpenseActivity(rows: ExpenseRow[], money: Money): VM.ActivityItemVM[] {
	// Go's selection sort: newest first, ties keep a deterministic but
	// non-stable order. A stable descending sort matches it for distinct dates.
	const sorted = [...rows];
	for (let i = 0; i < sorted.length; i++) {
		for (let j = i + 1; j < sorted.length; j++) {
			if (sorted[j].occurredOn > sorted[i].occurredOn)
				[sorted[i], sorted[j]] = [sorted[j], sorted[i]];
		}
	}
	return sorted.slice(0, LATEST).map((row) => ({
		id: row.id,
		day: row.occurredOn,
		title: row.title,
		amount: money(0 - row.amount),
		date: formatDateShort(row.occurredOn, 'Jan 2'),
		pillar: pillarLabel(row.pillar)
	}));
}

export function mapCategoryRows(categories: ExpenseCategory[]): VM.CategoryRowVM[] {
	return categories.map((c) => ({
		id: c.id,
		name: c.name,
		pillarLabel: c.pillar && c.pillar.trim() ? pillarLabel(c.pillar) : 'All pillars',
		colorVar: c.pillar && c.pillar.trim() ? resolvePillar(c.pillar).colorVar : '',
		isDefault: c.isDefault,
		canDelete: !c.isDefault
	}));
}

export function mapCategoryOptions(categories: ExpenseCategory[]): VM.CategoryOptionVM[] {
	return categories.map((c) => {
		const has = !!(c.pillar && c.pillar.trim());
		return {
			id: c.id,
			name: c.name,
			pillarKey: has ? c.pillar! : '',
			pillarLabel: has ? pillarLabel(c.pillar!) : 'All pillars'
		};
	});
}

export function mapRecurringRows(
	templates: RecurringTemplate[],
	money: Money
): VM.RecurringTemplateVM[] {
	return templates.map((t) => ({
		id: t.id,
		title: t.title,
		amount: money(t.amount),
		pillar: pillarLabel(t.pillar),
		frequency: t.frequency === 'weekly' ? 'Weekly' : 'Monthly'
	}));
}

/** Whether a row of the drift is of a plan item, whose target can be nothing. Older answers have no id. */
const isPlanned = (row: { id?: string; targetAmount: number }) =>
	row.id ? !row.id.startsWith('unbudgeted-') : row.targetAmount > 0;

function mapBudgetDrift(value: BudgetDriftDashboard, moneyIn: MoneyIn): VM.BudgetDriftVM {
	const ccy = value.currencyCode;
	// The size of a drift: its percentage has the sign.
	const size = (amount: number) => moneyIn(Math.abs(amount), ccy);
	const surplus = Math.max(0, value.totalTarget - value.totalActual);
	const vm: VM.BudgetDriftVM = {
		snapshotID: value.snapshotId,
		revision: value.revision,
		currencyCode: ccy,
		level: value.totalLevel,
		levelLabel: driftLevelLabel(value.totalLevel),
		totalTarget: size(value.totalTarget),
		totalActual: size(value.totalActual),
		driftAmount: size(value.totalDriftAmount),
		driftPercent: optionalPercent(value.totalDriftPercent),
		lostCapital: size(value.lostInvestmentCapital),
		investmentTarget: size(value.investmentContributionTarget),
		surplusReady: size(surplus),
		hasTargets: value.totalTarget > 0,
		categories: [],
		hasSuggestions: false
	};
	for (const c of value.categories ?? []) {
		if (c.allocationKind !== 'expense') continue;
		const suggested = Math.min(Math.max(c.driftAmount, 0), c.targetAmount);
		// The server rates any spending without a target red. It is over nothing.
		const inPlan = isPlanned(c);
		const row: VM.CategoryDriftVM = {
			id: c.id,
			title: c.title,
			inPlan,
			target: inPlan ? size(c.targetAmount) : '',
			actual: size(c.actualAmount),
			drift: size(c.driftAmount),
			driftPercent: c.driftPercent == null ? '' : optionalPercent(c.driftPercent),
			level: c.level,
			levelLabel: inPlan ? driftLevelLabel(c.level) : 'Not in plan',
			eligible: c.reallocationEligible && c.level === 'red' && suggested > 0,
			suggestedCut: suggested,
			suggestedCutLabel: size(suggested)
		};
		vm.hasSuggestions = vm.hasSuggestions || row.eligible;
		vm.categories.push(row);
	}
	return vm;
}

/**
 * `units` prints a number of shares. `month` names the month of the figures, unless it is the one
 * shown. `plan` is the drift of that same month, which tells what the amounts are; null if unknown.
 */
export function mapSpendToUnits(
	value: SpendToUnitsCapacity | null,
	moneyIn: MoneyIn,
	units: (v: number) => string,
	month: string,
	plan: BudgetDriftDashboard | null
): VM.SpendToUnitsVM | null {
	if (!value || !value.symbol) return null;
	const ccy = value.currencyCode;
	const priceCurrency = value.priceCurrency || ccy;
	// The backend divides the amount by the price without converting it, so the
	// units of a fund that is priced in another currency are not right.
	const unitsOf = (v: number | null | undefined) =>
		v != null && v > 0 && priceCurrency.toUpperCase() === ccy.toUpperCase() ? units(v) : '';
	// These rows have no id. The backend makes them from the drift, in its order, and the
	// drift has one. An expense may have come between the two answers, so they must agree.
	const over = (plan?.categories ?? []).filter(
		(c) => c.allocationKind === 'expense' && c.driftAmount > 0
	);
	const plannedOf = (at: number, title: string, amount: number): boolean | null => {
		const row = over[at];
		return row?.title === title && cents(row.driftAmount) === cents(amount) ? isPlanned(row) : null;
	};
	return {
		symbol: value.symbol,
		month,
		surplus: moneyIn(value.surplusAmount, ccy),
		hasSurplus: value.surplusAmount > 0,
		source: !plan ? '' : plan.investmentContributionTarget > 0 ? 'investment' : 'spending',
		units: unitsOf(value.surplusUnits),
		price: value.price != null ? moneyIn(value.price, priceCurrency) : '',
		quoteStale: value.price != null && value.quoteStale,
		disclaimer: value.disclaimer,
		overspend: (value.categories ?? []).map((row, at) => ({
			title: row.title,
			amount: moneyIn(row.overspendAmount, ccy),
			units: unitsOf(row.units),
			planned: plannedOf(at, row.title, row.overspendAmount)
		}))
	};
}

/** Swallow a failed backend call into `fallback`, logging like the Go slog.Warn. */
async function soft<T>(label: string, p: Promise<T>, fallback: T): Promise<T> {
	try {
		return (await p) ?? fallback;
	} catch (err) {
		console.warn(label, err);
		return fallback;
	}
}

export function getSnapshot(event: RequestEvent, m: Month): Promise<BudgetSnapshot | null> {
	return apiJSON<BudgetSnapshot[]>(event, 'GET', '/v1/budget/snapshots', undefined, {
		query: { year: m.year, month: m.month }
	}).then((rows) => (rows && rows.length > 0 ? rows[0] : null));
}

/**
 * The budget whose currency the month's expenses are in: its own, else the latest
 * one, future months included, which the backend copies when it creates the month.
 */
export async function getSpendSnapshot(
	event: RequestEvent,
	m: Month
): Promise<BudgetSnapshot | null> {
	return (await getSnapshot(event, m)) ?? getLatestSnapshot(event);
}

export async function getLatestSnapshot(event: RequestEvent): Promise<BudgetSnapshot | null> {
	const all = await apiJSON<BudgetSnapshot[]>(event, 'GET', '/v1/budget/snapshots');
	return (all ?? []).reduce<BudgetSnapshot | null>(
		(latest, s) => (latest && latest.monthStart >= s.monthStart ? latest : s),
		null
	);
}

/** What a scanned receipt compares its currency with; null when the lookup failed. */
export async function getMonthBudget(event: RequestEvent, m: Month): Promise<MonthBudget | null> {
	const month = monthQueryString(m);
	try {
		const snapshot = await getSpendSnapshot(event, m);
		const currency = snapshot?.currencyCode?.trim().toUpperCase() || null;
		if (!snapshot || snapshot.monthStart.startsWith(month)) return { month, currency };
		return { month, currency, latest: snapshot.monthStart.slice(0, 7) };
	} catch (err) {
		console.warn('budget currency lookup failed', err);
		return null;
	}
}

export const listCategories = (event: RequestEvent) =>
	soft(
		'expense categories fetch failed',
		apiJSON<ExpenseCategory[]>(event, 'GET', '/v1/expenses/categories'),
		[]
	);

export const listRecurring = (event: RequestEvent) =>
	soft(
		'recurring templates fetch failed',
		apiJSON<RecurringTemplate[]>(event, 'GET', '/v1/expenses/recurring'),
		[]
	);

export const getPartner = (event: RequestEvent) =>
	soft(
		'household partner fetch failed',
		apiJSON<HouseholdPartner>(event, 'GET', '/v1/expenses/partner'),
		null
	);

interface ExpensePage {
	rows: ExpenseRow[];
	/** The backend has more: the time of the last of these rows. */
	next: string | null;
}

async function readExpenses(
	event: RequestEvent,
	query: Record<string, string | number>
): Promise<ExpensePage> {
	const res = await apiFetch(event, 'GET', '/v1/expenses', null, { query });
	if (!res.ok) throw new APIError(res.status, '');
	return {
		rows: (await res.json<ExpenseRow[] | null>()) ?? [],
		next: res.headers.get('x-next-cursor')
	};
}

/** The largest page GET /v1/expenses gives. */
const FULL_PAGE = 200;
/** How many of them are read after the first answer to add up a month. */
const SUM_PAGES = 4;

/** All expenses of a month whose first page is known; null when there are too many to read. */
async function readAllExpenses(
	event: RequestEvent,
	query: { from: string; to: string },
	first: ExpensePage
): Promise<ExpenseRow[] | null> {
	const rows = new Map(first.rows.map((row) => [row.id, row]));
	let next = first.next;
	for (let page = 0; next && page < SUM_PAGES; page++) {
		// The backend goes on before the time of the last row, and expenses have a day
		// only: the rest of that day would be left out. So the day is read again in full.
		const cursor = new Date(Date.parse(next) + 1).toISOString();
		const more = await readExpenses(event, { ...query, limit: FULL_PAGE, cursor });
		const known = rows.size;
		for (const row of more.rows) rows.set(row.id, row);
		next = more.next;
		// One day fills the page: there is no way past it.
		if (rows.size === known) break;
	}
	return next ? null : [...rows.values()];
}

/** The report's row for the month; null when there is none. */
const getMonthReport = (event: RequestEvent, query: { from: string; to: string }) =>
	attempt(
		'expenses month report fetch failed',
		apiJSON(event, 'GET', '/v1/reports/expenses', undefined, {
			query: { ...query, granularity: 'month' }
		}).then((body) =>
			Array.isArray(body) && body.length > 0 ? (body[0] as BudgetMonthSummary) : null
		)
	);

interface Spending {
	figures: MonthFigures | null;
	/** Why there are no figures, or that they are known. */
	state: VM.PlannerViewModel['spending'];
}

/** From the report, or from the month's expenses when there is no budget to report on. */
async function monthSpending(
	event: RequestEvent,
	range: { from: string; to: string },
	hasBudget: boolean,
	hasPartner: boolean,
	report: Loaded<BudgetMonthSummary | null>,
	/** The first page of all expenses of the month. */
	firstPage: () => Promise<Loaded<ExpensePage>>
): Promise<Spending> {
	if (!report.ok) return { figures: null, state: reportsUsedUp(report) ? 'refused' : 'failed' };
	if (report.value) return { figures: reportFigures(report.value, hasPartner), state: 'known' };
	const expenses = hasBudget ? null : await firstPage();
	if (!expenses?.ok) return { figures: null, state: 'failed' };
	const all = await attempt(
		'expenses of the month fetch failed',
		readAllExpenses(event, range, expenses.value)
	);
	if (!all.ok) return { figures: null, state: 'failed' };
	return all.value
		? { figures: listedFigures(all.value, hasPartner), state: 'known' }
		: { figures: null, state: 'tooMany' };
}

/**
 * A month without a budget spends in the currency of the latest one. Without
 * any, or when the month's budget could not be read, the currency is unknown.
 */
async function spendCurrency(
	event: RequestEvent,
	budget: Loaded<BudgetSnapshot | null>
): Promise<string | undefined> {
	if (!budget.ok) return undefined;
	const snapshot =
		budget.value ?? (await soft('latest budget fetch failed', getLatestSnapshot(event), null));
	return snapshot?.currencyCode;
}

/**
 * One pillar of a month, with the figures of its row on the budget page, and the
 * month's expenses in it. `isPro` may still be on its way.
 */
export async function loadPillarMonth(
	event: RequestEvent,
	month: Month,
	pillar: string,
	isPro: Promise<boolean>
) {
	const [from, to] = monthDateRange(month);
	const list = (key?: string) =>
		attempt(
			'expenses list fetch failed',
			readExpenses(event, { from, to, limit: FULL_PAGE, ...(key && { pillar: key }) })
		);
	const isPillar = (key: string) => key.trim().toLowerCase() === pillar.toLowerCase();
	const { key: fixedKey, isCustom } = resolvePillar(pillar);
	const [budgetRes, firstReport, fixedList, partner] = await Promise.all([
		attempt('expenses snapshots fetch failed', getSnapshot(event, month)),
		getMonthReport(event, { from, to }),
		isCustom ? null : list(fixedKey),
		isPro.then((pro) => (pro ? getPartner(event) : null))
	]);
	const snapshot = budgetRes.ok ? budgetRes.value : null;
	// As on the budget page: this report answered before the month's budget was made.
	const reportRes =
		snapshot && firstReport.ok && !firstReport.value
			? await getMonthReport(event, { from, to })
			: firstReport;
	const [{ figures, state }, currency] = await Promise.all([
		monthSpending(event, { from, to }, !!snapshot, !!partner?.displayName?.trim(), reportRes, () =>
			attempt('expenses of the month fetch failed', readExpenses(event, { from, to }))
		),
		spendCurrency(event, budgetRes)
	]);
	// The backend looks for a pillar letter by letter, and a link has it in small letters:
	// the month's figures tell how one of the person's own is spelled. Else all are asked for.
	const known = [figures?.actuals, figures?.plans, snapshot?.targetShares];
	const expensesRes =
		fixedList ?? (await list(known.flatMap((map) => Object.keys(map ?? {})).find(isPillar)));
	const money: Money = (value) => formatMoney(value, currency, event.locals.locale);
	const expenses = (expensesRes.ok ? expensesRes.value.rows : [])
		.filter((row) => isPillar(row.pillar))
		.map((row) => ({
			id: row.id,
			/** YYYY-MM-DD, which the edit form needs to find the expense. */
			day: row.occurredOn,
			title: row.title,
			amount: money(row.amount),
			date: shortDate(row.occurredOn)
		}));
	// Sentences in the person's language, like the amounts.
	const t = translator(event.locals.locale);
	const label = monthLabel(month);
	const noSpending = t('Could not load the spending of %@.', label);
	const cut = expensesRes.ok && !!expensesRes.value.next;
	const spent = pillarValue(figures?.actuals, pillar) !== 0;
	return {
		card: defaultPillarCards(
			month,
			snapshot?.netSalary ?? 0,
			snapshot?.targetShares,
			figures?.plans,
			figures?.actuals,
			money,
			pillar
		).find((card) => isPillar(card.key))!,
		usedUp:
			state === 'refused'
				? t(
						'The free plan’s reports for this month are used up, and what comes from them is missing here. They start again on the 1st of %@.',
						monthLabel(nextReportMonth())
					)
				: '',
		failures: [
			budgetRes.ok ? '' : t('Could not load the budget for %@.', label),
			// Expenses that could not be loaded are named in their own section.
			state === 'failed' && expensesRes.ok ? noSpending : ''
		].filter(Boolean),
		note:
			state === 'tooMany'
				? t('There are more expenses in %@ than this page can add up.', label)
				: figures?.own
					? t('Your share of shared spending')
					: '',
		listNote: [
			expensesRes.ok ? '' : noSpending,
			figures?.own && expenses.length ? t('Each expense in full, as paid') : '',
			cut ? t('This list covers the latest %@ expenses only.', FULL_PAGE) : '',
			expensesRes.ok && !cut && !expenses.length
				? spent
					? noSpending
					: `${t('No expenses in this pillar yet')}. ${t('Recorded spending in this pillar will show up here.')}`
				: ''
		]
			.filter(Boolean)
			.join('. '),
		expenses
	};
}

const getPlanItems = (event: RequestEvent) =>
	attempt('plan items fetch failed', apiJSON<BudgetPlanItem[]>(event, 'GET', '/v1/budget/items'));

export async function loadPlannerViewModel(
	event: RequestEvent,
	monthRaw: string | null,
	isPro: boolean
): Promise<VM.PlannerViewModel> {
	const month = parseExpensesMonth(monthRaw);
	const now = parseExpensesMonth(null);
	const vm: VM.PlannerViewModel = {
		hasLoadError: false,
		errorMessage: '',
		budgetFailed: false,
		activityFailed: false,
		planItemsFailed: false,
		categoriesFailed: false,
		recurringFailed: false,
		driftFailed: false,
		spending: 'known',
		reportsBack: '',
		monthLabel: monthLabel(month),
		monthQuery: monthQueryString(month),
		prevMonthURL: expensesPlannerURL(addMonths(month, -1)),
		nextMonthURL: expensesPlannerURL(addMonths(month, 1)),
		hasSnapshot: false,
		snapshotID: '',
		revision: 0,
		salary: '',
		plannedTotal: '',
		spentTotal: '',
		hasPlan: false,
		ownShare: false,
		spentPct: 0,
		overPlan: '',
		goalsTotal: '',
		leftOfGoals: '',
		overGoals: false,
		pillars: [],
		activity: [],
		activityCut: false,
		suggestions: [],
		suggestionsError: '',
		suggestionsRefused: false,
		planItems: [],
		categories: [],
		recurring: [],
		partnerName: '',
		hasPartner: false,
		isPro,
		drift: null,
		capacity: null,
		alertPolicy: null,
		discipline: null,
		reallocations: [],
		templates: [],
		financialGoals: [],
		portfolioLists: []
	};

	const [from, to] = monthDateRange(month);
	const [
		budgetRes,
		firstReport,
		expensesRes,
		suggestionsRes,
		firstPlanItems,
		categoriesRes,
		recurringRes,
		partner
	] = await Promise.all([
		attempt('expenses snapshots fetch failed', getSnapshot(event, month)),
		getMonthReport(event, { from, to }),
		attempt('expenses list fetch failed', readExpenses(event, { from, to })),
		attempt(
			'expenses suggestions fetch failed',
			apiJSON<{ suggestions?: ReportSuggestion[] } | null>(
				event,
				'GET',
				'/v1/reports/suggestions',
				undefined,
				{ query: { from, to } }
			)
		),
		getPlanItems(event),
		attempt(
			'expense categories fetch failed',
			apiJSON<ExpenseCategory[]>(event, 'GET', '/v1/expenses/categories')
		),
		isPro
			? attempt(
					'recurring templates fetch failed',
					apiJSON<RecurringTemplate[]>(event, 'GET', '/v1/expenses/recurring')
				)
			: null,
		isPro ? getPartner(event) : Promise.resolve(null)
	]);
	if (reportsUsedUp(suggestionsRes)) vm.suggestionsRefused = true;
	else if (!suggestionsRes.ok) vm.suggestionsError = 'Could not load suggestions.';
	else if (!suggestionsRes.value) vm.suggestionsError = 'No suggestions available.';
	const snapshot = budgetRes.ok ? budgetRes.value : null;
	const expenseRows = expensesRes.ok ? expensesRes.value.rows : [];
	vm.budgetFailed = !budgetRes.ok;
	vm.activityFailed = !expensesRes.ok;
	vm.categoriesFailed = !categoriesRes.ok;
	vm.recurringFailed = !!recurringRes && !recurringRes.ok;

	// Reading the budget is what copies last month's plan into a new month. A report
	// without a row for it, and the plan asked for with it, answered before the copy.
	const tooEarly = !!snapshot && firstReport.ok && !firstReport.value;
	let reportRes = firstReport;
	let planItemsRes = firstPlanItems;
	let drift: BudgetDriftDashboard | null = null;
	let discipline: BudgetDisciplineSummary | null = null;
	let reallocations: BudgetReallocationEvent[] = [];
	let templates: BudgetTemplate[] = [];
	let goals: FinancialGoal[] = [];
	let portfolios: PortfolioList[] = [];
	if (snapshot) {
		[drift, discipline, reallocations, templates, goals, portfolios, reportRes, planItemsRes] =
			await Promise.all([
				soft(
					'budget drift fetch failed',
					apiJSON<BudgetDriftDashboard>(event, 'GET', `/v1/budget/snapshots/${snapshot.id}/drift`),
					null
				),
				soft(
					'budget discipline fetch failed',
					apiJSON<BudgetDisciplineSummary>(event, 'GET', '/v1/budget/discipline', undefined, {
						query: { months: 6 }
					}),
					null
				),
				isPro
					? soft(
							'reallocations fetch failed',
							apiJSON<BudgetReallocationEvent[]>(event, 'GET', '/v1/budget/reallocations'),
							[]
						)
					: [],
				isPro
					? soft(
							'budget templates fetch failed',
							apiJSON<BudgetTemplate[]>(event, 'GET', '/v1/budget/templates'),
							[]
						)
					: [],
				isPro
					? soft(
							'financial goals fetch failed',
							apiJSON<FinancialGoal[]>(event, 'GET', '/v1/financial-goals'),
							[]
						)
					: [],
				isPro
					? soft(
							'portfolio lists fetch failed',
							apiJSON<PortfolioList[]>(event, 'GET', '/v1/portfolio/lists'),
							[]
						)
					: [],
				tooEarly ? getMonthReport(event, { from, to }) : firstReport,
				tooEarly ? getPlanItems(event) : firstPlanItems
			]);
	}
	const monthSummary = reportRes.ok ? reportRes.value : null;
	if (vm.suggestionsRefused || reportsUsedUp(reportRes))
		vm.reportsBack = monthLabel(nextReportMonth());

	const spendIn = await spendCurrency(event, budgetRes);
	const moneyIn: MoneyIn = (value, currency) => formatMoney(value, currency, event.locals.locale);
	const money: Money = (value) => moneyIn(value, spendIn);

	if (snapshot) {
		vm.hasSnapshot = true;
		vm.snapshotID = snapshot.id;
		vm.revision = snapshot.revision;
		vm.salary = money(snapshot.netSalary);
		vm.alertPolicy = {
			categoryThreshold: formatOptionalFloat(snapshot.categoryDriftThreshold),
			totalThreshold: formatOptionalFloat(snapshot.totalDriftThreshold),
			alertsEnabled: snapshot.alertsEnabled,
			alertOnUnbudgeted: snapshot.alertOnUnbudgeted
		};
	}
	if (drift) vm.drift = mapBudgetDrift(drift, moneyIn);
	else vm.driftFailed = !!snapshot;
	vm.capacity = mapSpendToUnits(
		await soft(
			'dca capacity fetch failed',
			apiJSON<SpendToUnitsCapacity>(event, 'GET', '/v1/budget/dca-capacity'),
			null
		),
		moneyIn,
		(v) =>
			new Intl.NumberFormat(intlLocale(event.locals.locale), { maximumFractionDigits: 2 }).format(
				v
			),
		// It answers for the present month, whichever one the page shows.
		vm.monthQuery === monthQueryString(now) ? '' : monthLabel(now),
		vm.monthQuery === monthQueryString(now) ? drift : null
	);
	if (discipline) {
		vm.discipline = {
			score: optionalScore(discipline.currentScore),
			streak: `${discipline.completedMonthStreak} mo`,
			compliance: `${discipline.compliantMonths}/${discipline.evaluatedMonths}`
		};
	}
	vm.reallocations = (reallocations ?? []).map((e) => ({
		effectiveMonth: formatDateShort(e.effectiveMonth, 'Jan 2006'),
		freedCapital: money(e.freedCapital)
	}));
	vm.templates = (templates ?? []).map((t) => ({ id: t.id, name: t.name }));
	vm.financialGoals = (goals ?? []).map((g) => ({
		id: g.id,
		name: g.name,
		portfolioID: g.portfolioListId
	}));
	vm.portfolioLists = (portfolios ?? []).map((p) => ({ id: p.id, name: p.name }));

	const partnerName = partner?.displayName?.trim();
	if (partnerName) {
		vm.hasPartner = true;
		vm.partnerName = partnerName;
	}

	const { figures, state } = await monthSpending(
		event,
		{ from, to },
		!!snapshot,
		vm.hasPartner,
		reportRes,
		() => Promise.resolve(expensesRes)
	);
	vm.spending = state;
	if (monthSummary && figures) {
		vm.plannedTotal = money(figures.planned);
		if (monthSummary.salary > 0 && !vm.hasSnapshot) vm.salary = money(monthSummary.salary);
	}
	if (figures) {
		const planned = cents(figures.planned) / 100;
		const spent = cents(figures.spent) / 100;
		vm.spentTotal = money(spent);
		vm.ownShare = figures.own;
		if (planned > 0) {
			vm.hasPlan = true;
			vm.spentPct = (spent / planned) * 100;
			if (spent > planned) vm.overPlan = money(spent - planned);
		}
	}

	vm.pillars = defaultPillarCards(
		month,
		snapshot?.netSalary ?? 0,
		snapshot?.targetShares,
		figures?.plans,
		figures?.actuals,
		money
	);
	// The sum of the goals in the table, so that the two agree to the cent.
	const goalCents = vm.pillars.reduce((sum, p) => sum + p.targetCents, 0);
	if (goalCents > 0) {
		vm.goalsTotal = money(goalCents / 100);
		if (figures) {
			const left = goalCents - cents(figures.spent);
			vm.leftOfGoals = money(Math.abs(left) / 100);
			vm.overGoals = left < 0;
		}
	}
	vm.activity = mapExpenseActivity(expenseRows, money);
	vm.activityCut = expenseRows.length > LATEST;

	// The answer has the items of every month.
	const ofMonth = (all: typeof planItemsRes) =>
		all.ok ? (all.value ?? []).filter((item) => item.snapshotId === snapshot?.id) : [];
	// The items may have answered before the month's copy was there, and the rest after it.
	const hasPlanItems = monthSummary
		? monthSummary.planned > 0
		: !!drift?.categories?.some(isPlanned);
	const contradicted = () =>
		!!snapshot && hasPlanItems && planItemsRes.ok && ofMonth(planItemsRes).length === 0;
	if (!tooEarly && contradicted()) planItemsRes = await getPlanItems(event);
	for (const item of ofMonth(planItemsRes)) {
		vm.planItems.push({
			id: item.id,
			title: item.title,
			pillar: pillarLabel(item.pillar),
			planned: money(item.plannedAmount),
			plannedValue: item.plannedAmount,
			targetType: item.targetType,
			incomePercentage: formatOptionalFloat(item.incomePercentage),
			thresholdOverride: formatOptionalFloat(item.thresholdOverride),
			reallocationEligible: item.reallocationEligible
		});
	}
	// Nor is a plan known to be empty while the report still has no row for its month.
	vm.planItemsFailed =
		!budgetRes.ok ||
		(!!snapshot &&
			(!planItemsRes.ok ||
				contradicted() ||
				(tooEarly && !monthSummary && vm.planItems.length === 0)));
	const suggestions = suggestionsRes.ok ? suggestionsRes.value?.suggestions : null;
	vm.suggestions = (suggestions ?? []).map((s) => ({
		id: s.id,
		title: s.title,
		message: s.message,
		savings: money(s.recommendedSavings),
		savingsValue: s.recommendedSavings
	}));
	vm.categories = mapCategoryRows(categoriesRes.ok ? (categoriesRes.value ?? []) : []);
	vm.recurring = mapRecurringRows(recurringRes?.ok ? (recurringRes.value ?? []) : [], money);
	return vm;
}

// ---- tax teaser (ExpensesTaxTeaser) ----

function formatTaxMoney(v: TaxMoney | null | undefined, locale: Locale): string {
	if (!v) return '';
	if (!(v.currency ?? '').trim() && v.amount === 0) return '';
	return formatMoney(v.amount, v.currency, locale);
}

export async function loadTaxTeaser(
	event: RequestEvent,
	jurisdictionRaw: string | null,
	taxYearRaw: string | null
): Promise<VM.TaxTeaserVM> {
	const vm: VM.TaxTeaserVM = {
		jurisdiction: (jurisdictionRaw ?? '').trim().toUpperCase() || 'US',
		taxYear: new Date().getFullYear(),
		estimatedDrag: '',
		netBenefit: '',
		optimization: '',
		loadError: false,
		hasData: false
	};
	const parsed = /^[+-]?\d+$/.test(taxYearRaw ?? '') ? Number(taxYearRaw) : NaN;
	if (parsed >= 2020) vm.taxYear = parsed;
	try {
		const dashboard = await apiJSON<TaxDashboard>(event, 'GET', '/v1/tax/dashboard', undefined, {
			query: { jurisdiction: vm.jurisdiction, taxYear: vm.taxYear }
		});
		if (!dashboard.profileComplete) {
			vm.hasData = false;
		} else {
			vm.hasData = true;
			vm.estimatedDrag = dashboard.taxDrag
				? formatTaxMoney(dashboard.taxDrag.projectedYearEndTax, event.locals.locale)
				: formatTaxMoney(dashboard.summary?.embeddedUnrealizedLiability, event.locals.locale);
			vm.netBenefit = formatTaxMoney(dashboard.summary?.estimatedNetBenefit, event.locals.locale);
			const count = dashboard.opportunities?.length ?? 0;
			vm.optimization =
				count === 0
					? ''
					: count === 1
						? '1 optimization opportunity identified'
						: `${count} optimization opportunities identified`;
		}
	} catch {
		vm.loadError = true;
	}
	return vm;
}
