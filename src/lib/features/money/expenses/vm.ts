// View models from norviq-web internal/pages/expenses/viewmodel.go, camelCased.
import type { Option } from '#lib/components/norviq/types.js';
import { BUDGET_PILLARS } from '../pillars.js';
import type { MonthBudget } from './types.js';

export interface PlannerViewModel {
	hasLoadError: boolean;
	errorMessage: string;
	/** Parts that could not be loaded. An empty one, and a month without a budget, are not failures. */
	budgetFailed: boolean;
	activityFailed: boolean;
	planItemsFailed: boolean;
	categoriesFailed: boolean;
	recurringFailed: boolean;
	driftFailed: boolean;
	/** Whether the month's spending is known, and why not. `tooMany`: expenses, to add up here. */
	spending: 'known' | 'failed' | 'refused' | 'tooMany';
	/** The plan's reports of this month are used up: the month they start again in ("February 2027"). */
	reportsBack: string;
	monthLabel: string;
	monthQuery: string;
	prevMonthURL: string;
	nextMonthURL: string;
	hasSnapshot: boolean;
	snapshotID: string;
	/** The budget's revision, which a change of it has to name. */
	revision: number;
	salary: string;
	/** Empty without a budget for the month, and when the report could not be loaded. */
	plannedTotal: string;
	/** Empty when the month's spending could not be loaded. */
	spentTotal: string;
	/** Planned and spent are the person's share of shared spending, not the whole. */
	ownShare: boolean;
	/** The month has something planned. */
	hasPlan: boolean;
	/** Share of the plan that is spent, above 100 over it; 0 when nothing is planned. */
	spentPct: number;
	/** By how much the spending exceeds the plan; empty when it does not. */
	overPlan: string;
	/** The sum of the pillars' goals, and that minus the spending; empty without a goal. */
	goalsTotal: string;
	leftOfGoals: string;
	/** The spending is above the goals: `leftOfGoals` is then by how much. */
	overGoals: boolean;
	pillars: PillarCardVM[];
	activity: ActivityItemVM[];
	/** The month has more expenses than the list. */
	activityCut: boolean;
	suggestions: SuggestionVM[];
	suggestionsError: string;
	/** There is no report to take suggestions from: see `reportsBack`. */
	suggestionsRefused: boolean;
	planItems: PlanItemVM[];
	categories: CategoryRowVM[];
	recurring: RecurringTemplateVM[];
	partnerName: string;
	hasPartner: boolean;
	isPro: boolean;
	drift: BudgetDriftVM | null;
	capacity: SpendToUnitsVM | null;
	alertPolicy: BudgetAlertPolicyVM | null;
	discipline: BudgetDisciplineVM | null;
	reallocations: { effectiveMonth: string; freedCapital: string }[];
	templates: { id: string; name: string }[];
	financialGoals: { id: string; name: string; portfolioID: string }[];
	portfolioLists: { id: string; name: string }[];
}

export interface BudgetDriftVM {
	snapshotID: string;
	revision: number;
	currencyCode: string;
	level: string;
	levelLabel: string;
	totalTarget: string;
	totalActual: string;
	driftAmount: string;
	driftPercent: string;
	lostCapital: string;
	investmentTarget: string;
	surplusReady: string;
	/** False when no spending targets are set: every figure would read $0.00. */
	hasTargets: boolean;
	categories: CategoryDriftVM[];
	hasSuggestions: boolean;
}

export interface CategoryDriftVM {
	id: string;
	title: string;
	/** False for spending without a planned amount: it has no target and no percentage. */
	inPlan: boolean;
	target: string;
	actual: string;
	drift: string;
	driftPercent: string;
	level: string;
	levelLabel: string;
	eligible: boolean;
	suggestedCut: number;
	suggestedCutLabel: string;
}

export interface SpendToUnitsVM {
	symbol: string;
	/** The month the figures are of ("January 2027"), when it is not the one shown. */
	month: string;
	surplus: string;
	hasSurplus: boolean;
	/** What the surplus is taken from; empty when the plan of its month is not known. */
	source: 'investment' | 'spending' | '';
	/** Empty when unknown. */
	units: string;
	price: string;
	quoteStale: boolean;
	disclaimer: string;
	/** `planned` is null when it is not known whether a plan item has this spending. */
	overspend: { title: string; amount: string; units: string; planned: boolean | null }[];
}

export interface BudgetDisciplineVM {
	score: string;
	streak: string;
	compliance: string;
}

export interface BudgetAlertPolicyVM {
	categoryThreshold: string;
	totalThreshold: string;
	alertsEnabled: boolean;
	alertOnUnbudgeted: boolean;
}

export interface PillarCardVM {
	key: string;
	label: string;
	hint: string;
	colorVar: string;
	isCustom: boolean;
	targetCents: number;
	/** An amount that does not exist, or could not be loaded, is empty. */
	target: string;
	planned: string;
	spent: string;
	/** What is left of the goal; by how much it is exceeded when `overspent`. */
	left: string;
	overspent: boolean;
	/** Whole percent of the goal that is spent, above 100 over it. */
	spentShare: number | null;
	hasTarget: boolean;
	detailURL: string;
}

export interface ActivityItemVM {
	id: string;
	/** YYYY-MM-DD, which the edit form needs to find the expense. */
	day: string;
	title: string;
	amount: string;
	date: string;
	pillar: string;
}

export interface SuggestionVM {
	id: string;
	title: string;
	message: string;
	savings: string;
	savingsValue: number;
}

export interface PlanItemVM {
	id: string;
	title: string;
	pillar: string;
	planned: string;
	plannedValue: number;
	targetType: string;
	incomePercentage: string;
	thresholdOverride: string;
	reallocationEligible: boolean;
}

export interface CategoryRowVM {
	id: string;
	name: string;
	pillarLabel: string;
	/** The pillar's color; empty for a category of all pillars. */
	colorVar: string;
	isDefault: boolean;
	canDelete: boolean;
}

export interface RecurringTemplateVM {
	id: string;
	title: string;
	amount: string;
	pillar: string;
	frequency: string;
}

export interface CategoryOptionVM {
	id: string;
	name: string;
	pillarKey: string;
	pillarLabel: string;
}

export interface TaxTeaserVM {
	jurisdiction: string;
	taxYear: number;
	estimatedDrag: string;
	netBenefit: string;
	optimization: string;
	loadError: boolean;
	hasData: boolean;
}

export interface RecordExpenseFormVM {
	monthQuery: string;
	title: string;
	amount: string;
	pillar: string;
	categories: CategoryOptionVM[];
	selectedCategory: string;
	notes: string;
	splitMode: string;
	userSharePercent: string;
	hasPartner: boolean;
	/** null when the budget could not be looked up. */
	budget: MonthBudget | null;
	error: string;
}

export interface EditExpenseFormVM {
	/** Where the form posts: the expense, its day, and the page to go back to. */
	action: string;
	title: string;
	amount: string;
	date: string;
	pillar: string;
	/** Offered with the standard ones: it may be a custom one. */
	savedPillar: string;
	categories: CategoryOptionVM[];
	selectedCategory: string;
	notes: string;
	splitMode: string;
	userSharePercent: string;
	hasPartner: boolean;
	/** The expense could not be read, so there is nothing to edit. */
	missing: boolean;
	error: string;
}

export interface SalaryFormVM {
	monthQuery: string;
	snapshotID: string;
	salary: string;
	/** `stored`: what `value` was filled with; null only for a page from before it. */
	shares: { key: string; label: string; hint: string; value: string; stored: string | null }[];
	/** The salary the form was filled with; null only for a page from before it. */
	storedSalary: string | null;
	/** The chosen budget currency; '' when the stored one could not be looked up. */
	currency: string;
	/** What was preselected: a PATCH sends `currency` only when it differs. */
	storedCurrency: string;
	currencies: { value: string; label: string }[];
	error: string;
}

export interface PlanItemFormVM {
	monthQuery: string;
	snapshotID: string;
	itemID: string;
	title: string;
	plannedAmount: string;
	pillar: string;
	splitMode: string;
	userSharePercent: string;
	hasPartner: boolean;
	isEdit: boolean;
	error: string;
}

export interface CategoryFormVM {
	monthQuery: string;
	name: string;
	pillar: string;
	error: string;
}

export interface RecurringTemplateFormVM {
	monthQuery: string;
	templateID: string;
	title: string;
	amount: string;
	pillar: string;
	frequency: string;
	categoryID: string;
	splitMode: string;
	userSharePercent: string;
	categories: CategoryOptionVM[];
	hasPartner: boolean;
	isEdit: boolean;
	error: string;
}

export interface PartnerFormVM {
	displayName: string;
	defaultSharePercent: string;
	error: string;
}

// ---- option builders (viewmodel.go) ----

export function categoryOptionLabel(
	c: CategoryOptionVM,
	label: (text: string) => string = (text) => text
): string {
	if (c.pillarLabel !== '' && c.pillarLabel !== 'All pillars')
		return `${label(c.name)} (${label(c.pillarLabel)})`;
	return label(c.name);
}

export const pillarOptions = (selected: string): Option[] =>
	BUDGET_PILLARS.map((p) => ({ value: p.key, label: p.label, selected: selected === p.key }));

export const pillarOptionsWithAll = (selected: string): Option[] => [
	{ value: '', label: 'All pillars', selected: selected === '' },
	...pillarOptions(selected)
];

export const splitModeOptions = (selected: string): Option[] => [
	{ value: 'personal', label: 'Personal', selected: selected === 'personal' || selected === '' },
	{ value: 'shared', label: 'Shared with partner', selected: selected === 'shared' }
];

export const frequencyOptions = (selected: string): Option[] => [
	{ value: 'monthly', label: 'Monthly', selected: selected === 'monthly' || selected === '' },
	{ value: 'weekly', label: 'Weekly', selected: selected === 'weekly' }
];

/** `label` translates the default category and pillar names. */
export const categoryOptions = (
	categories: CategoryOptionVM[],
	selected: string,
	label?: (text: string) => string
): Option[] => [
	{ value: '', label: 'None', selected: selected === '' },
	...categories.map((c) => ({
		value: c.id,
		label: categoryOptionLabel(c, label),
		selected: selected === c.id
	}))
];

export const destinationPortfolioOptions = (
	portfolios: { id: string; name: string }[]
): Option[] => [
	{ value: '', label: 'General Investments bucket' },
	...portfolios.map((p) => ({ value: p.id, label: p.name }))
];

export const destinationGoalOptions = (
	goals: { id: string; name: string; portfolioID: string }[]
): Option[] => [
	{ value: '', label: 'No linked goal' },
	...goals.map((g) => ({ value: g.id, label: g.name, attrs: { 'data-portfolio': g.portfolioID } }))
];

/** One line per pillar, in the order of the pillars; the categories of all pillars come last. */
export function categoriesByPillar(
	rows: CategoryRowVM[]
): { pillar: string; rows: CategoryRowVM[] }[] {
	const lines = new Map<string, CategoryRowVM[]>();
	for (const row of rows) lines.set(row.pillarLabel, [...(lines.get(row.pillarLabel) ?? []), row]);
	const rank = ([pillar, [first]]: [string, CategoryRowVM[]]) => {
		if (first.colorVar === '') return BUDGET_PILLARS.length + 1;
		const known = BUDGET_PILLARS.findIndex((p) => p.label === pillar);
		return known < 0 ? BUDGET_PILLARS.length : known;
	};
	return [...lines]
		.toSorted((a, b) => rank(a) - rank(b) || (a[0] < b[0] ? -1 : 1))
		.map(([pillar, of]) => ({ pillar, rows: of }));
}
