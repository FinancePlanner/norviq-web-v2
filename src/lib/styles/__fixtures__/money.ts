// The pages under /expenses with made-up data: a long name, millions, a month
// without spending. Each entry is what render() takes.
import type { Component } from 'svelte';
import { buildYearViewModel } from '#lib/features/money/expenses/year.js';
import type { ResultViewModel } from '#lib/features/money/financing/financing.js';
import type { ImportReviewVM } from '#lib/features/money/import/vm.js';
import type { ReceiptImportState } from '#lib/features/money/receipts/types.js';
import BulkPage from '../../../routes/(app)/expenses/bulk/+page.svelte';
import EditPage from '../../../routes/(app)/expenses/[id]/edit/+page.svelte';
import FinancingPage from '../../../routes/(app)/expenses/financing/+page.svelte';
import ImportPage from '../../../routes/(app)/expenses/import/+page.svelte';
import PillarPage from '../../../routes/(app)/expenses/categories/[pillar]/+page.svelte';
import PlanItemPage from '../../../routes/(app)/expenses/plan-item/[id]/+page.svelte';
import ReceiptsPage from '../../../routes/(app)/expenses/receipt/import/+page.svelte';
import SalaryPage from '../../../routes/(app)/expenses/salary/+page.svelte';
import YearPage from '../../../routes/(app)/expenses/year/+page.svelte';

export const LONG = 'Armazém do Ginjal Restaurante e Cervejaria Ribeirinha, mesa para oito pessoas';

export const PLAN_ITEM = {
	monthQuery: '2026-11',
	snapshotID: 's1',
	itemID: 'i1',
	title: 'Rent',
	plannedAmount: '1250',
	pillar: 'fundamentals',
	splitMode: 'personal',
	userSharePercent: '100',
	hasPartner: false,
	isEdit: true,
	error: ''
};

const pillar = {
	monthLabel: 'November 2026',
	monthQuery: '2026-11',
	backURL: '/expenses?month=2026-11',
	card: {
		key: 'fun',
		label: 'Fun',
		hint: 'Dining, travel, hobbies',
		colorVar: '--color-pillar-fun',
		isCustom: false,
		targetCents: 126000,
		target: '€1,260.00',
		planned: '€1,234,567.89',
		spent: '€1,234,567.89',
		left: '€1,233,307.89',
		overspent: true,
		spentShare: 97981,
		hasTarget: true,
		detailURL: '/expenses/categories/fun?month=2026-11'
	},
	usedUp: '',
	failures: ['Could not load the budget for November 2026.'],
	note: 'Your share of shared spending',
	listNote: 'Each expense in full, as paid',
	expenses: [
		{ id: 'e1', day: '2026-11-07', title: LONG, amount: '€1,234,567.89', date: 'Nov 07' },
		{ id: 'e2', day: '2026-11-09', title: 'Cinema', amount: '€19.00', date: 'Nov 09' }
	]
};

const year = buildYearViewModel(
	Array.from({ length: 8 }, (_, i) => ({
		monthStart: `2026-0${i + 1}-01`,
		actual: 900000 + i * 41234.56,
		planned: 1234567.89
	})),
	[
		{ year: 2025, actual: 7000000, planned: 9000000 },
		{ year: 2026, actual: 8354567.89, planned: 9876543.12 }
	],
	2026,
	{ currency: 'EUR', locale: 'en' }
);

const planItem = (id: string, title: string) => ({
	id,
	title,
	pillar: 'Fundamentals',
	planned: '€1,250.00',
	plannedValue: 1234567.89,
	targetType: 'percentageIncome',
	incomePercentage: '12.55',
	thresholdOverride: '',
	reallocationEligible: true
});
const bulk = {
	monthLabel: 'November 2026',
	monthQuery: '2026-11',
	drift: { snapshotID: 's1', revision: 4 },
	planItems: [planItem('i1', 'Rent'), planItem('i2', LONG)]
};

const result: ResultViewModel = {
	title: 'Apartamento T3 com varanda e lugar de estacionamento',
	currency: 'EUR',
	monthlyPayment: 1284567.89,
	totalPaid: 1284567.89,
	creditCost: 53087.65,
	cashFlowStatus: 'within savings target',
	cashFlowMessage: 'You still reach your savings target while you pay this plan.',
	benchmarkMessage: 'Lenders in Portugal usually stay below this share of net income.',
	benchmarkStatus: 'above_guidance',
	benchmarkRatio: 38.4,
	guidanceMinimum: 30,
	guidanceMaximum: 35,
	incomeBasis: 'net',
	planPayloadFields: [['title', 'x']],
	saved: true
};
const plan = (title: string, monthlyPayment: number) => ({
	title,
	market: 'PT',
	currency: 'EUR',
	monthlyPayment,
	termMonths: 360
});

const review: ImportReviewVM = {
	sessionID: 's',
	fileName: 'household-expenses-2026-final-version-for-the-accountant.xlsx',
	sheetName: 'Sheet1',
	error: '',
	totalRows: 42,
	importableRows: 31,
	duplicateRows: 4,
	attentionRows: 5,
	excludedRows: 2,
	totalAmount: 0,
	dateRange: '2 Nov 2026 → 29 Dec 2026',
	warnings: ['Two sheets were empty.'],
	columns: [
		{
			letter: 'A',
			header: 'Description of the movement',
			sample: LONG,
			field: 'title',
			confidence: 0.4,
			lowConfidence: true
		}
	],
	categories: [{ sourceValue: LONG, pillar: '', category: '', needsPillar: true }],
	currencies: ['GBP'],
	rows: [
		{
			row: 2,
			title: LONG,
			amount: '€1,234,567.89',
			occurredOn: '2 Nov 2026',
			category: 'Restaurants',
			status: 'ready',
			statusLabel: 'Ready',
			message: 'A similar expense is already there.',
			importable: true
		}
	],
	truncated: false,
	amountSign: 'positive',
	dateOrder: 'dmy'
};

const receipts: ReceiptImportState = {
	kind: 'review',
	vm: {
		receipts: [
			{
				index: 0,
				merchant: LONG,
				date: '2026-11-07',
				day: '7 Nov 2026',
				currency: 'EUR',
				total: '1234567.89',
				lines: [
					{ index: 0, title: LONG, amount: '1234567.89', pillar: 'fun', externalID: '' },
					{ index: 1, title: 'Pão', amount: '0.20', pillar: 'fundamentals', externalID: '' }
				],
				warning: 'The articles do not add up to the total of the receipt.',
				singleLine: false,
				source: 'photo',
				taxIdentifier: '',
				vatTotal: ''
			}
		],
		errors: ['One photo could not be read.'],
		error: '',
		committed: false,
		imported: 0,
		skipped: 0,
		maxImages: 10,
		pillarOptions: [
			{ key: 'fundamentals', label: 'Fundamentals' },
			{ key: 'fun', label: 'Fun' }
		]
	}
};

const expense = {
	action: '/expenses/e1/edit',
	title: LONG,
	amount: '1234567.89',
	date: '2026-11-07',
	pillar: 'fun',
	savedPillar: 'fun',
	categories: [],
	selectedCategory: '',
	notes: '',
	splitMode: 'personal',
	userSharePercent: '',
	hasPartner: false,
	missing: false,
	error: ''
};

const of = (component: unknown, props: object): [Component, object] => [
	component as Component,
	props
];
export const MONEY_PAGES: Record<string, [Component, object]> = {
	pillar: of(PillarPage, { data: pillar }),
	year: of(YearPage, { data: year }),
	bulk: of(BulkPage, { data: bulk }),
	financing: of(FinancingPage, {
		data: { isPro: true, plans: [plan('Tesla', 412.5), plan(LONG, 1284567.89)] },
		form: { result, isPro: true }
	}),
	importReview: of(ImportPage, { data: {}, form: { panel: { kind: 'review', vm: review } } }),
	receipts: of(ReceiptsPage, { data: { state: receipts }, form: null }),
	salary: of(SalaryPage, {
		data: {
			vm: {
				monthQuery: '2026-11',
				snapshotID: 's1',
				salary: '4200',
				storedSalary: '4200',
				currency: 'EUR',
				storedCurrency: 'EUR',
				currencies: [],
				shares: ['Fundamentals', LONG].map((label, i) => ({
					key: 'p' + i,
					label,
					hint: 'Rent, groceries, utilities',
					value: '50',
					stored: null
				})),
				error: ''
			}
		}
	}),
	planItem: of(PlanItemPage, { data: { vm: PLAN_ITEM } }),
	editExpense: of(EditPage, {
		data: { vm: expense, backURL: '/expenses?month=2026-11' },
		form: null
	})
};
