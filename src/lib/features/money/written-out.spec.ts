import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);
vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$app/navigation', () => ({ goto: () => {}, invalidateAll: () => {} }));

// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import FinancingPage from '../../../routes/(app)/expenses/financing/+page.svelte';
import ImportReviewPanel from './import/ImportReviewPanel.svelte';
import ImportSummaryPanel from './import/ImportSummaryPanel.svelte';
import { buildImportReviewVM } from './import/vm.js';
import ReceiptImportPanel from './receipts/ReceiptImportPanel.svelte';
import { newReceiptImportVM, receiptEntryVM } from './receipts/vm.js';

/** The words on the page, without what a form sends. */
const text = (component: unknown, props: object) =>
	render(component as never, { props: props as never })
		.body.replace(/<!--.*?-->/gs, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/[ \t\n]+/g, ' ');

beforeEach(() => {
	state.page.data.locale = 'en';
});

describe.each([
	['en', '€1,284,567.89', '€412.50', 'Nov 2026', 'November 2026'],
	['pt-PT', '1\u00a0284\u00a0567,89\u00a0€', '412,50\u00a0€', 'nov. 2026', 'novembro de 2026']
] as const)('in %s', (locale, large, small, november, monthAndYear) => {
	beforeEach(() => {
		state.page.data.locale = locale;
	});

	it('the amounts of Financing have the form of the language', () => {
		const page = text(FinancingPage, {
			params: {},
			data: {
				isPro: true,
				plans: [
					{ title: 'Car', market: 'PT', currency: 'EUR', monthlyPayment: 412.5, termMonths: 60 }
				]
			},
			form: {
				isPro: true,
				result: {
					title: 'House',
					currency: 'EUR',
					monthlyPayment: 412.5,
					totalPaid: 1284567.89,
					creditCost: 0,
					cashFlowStatus: '',
					cashFlowMessage: '',
					benchmarkMessage: '',
					benchmarkStatus: '',
					benchmarkRatio: null,
					guidanceMinimum: null,
					guidanceMaximum: null,
					incomeBasis: null,
					planPayloadFields: [],
					saved: false
				}
			}
		});
		expect(page).toContain(large);
		expect(page.split(small)).toHaveLength(3);
		expect(page).not.toMatch(/EUR \d/);
	});

	it('the dates of an import are written out', () => {
		const vm = buildImportReviewVM(
			's1',
			'bank.xlsx',
			[],
			[],
			{
				totalRows: 2,
				importableRows: 1,
				duplicateRows: 0,
				needsAttentionRows: 1,
				excludedRows: 0,
				totalAmount: 1,
				dateRangeStart: '2026-11-02',
				dateRangeEnd: '2026-11-29',
				truncated: false,
				rows: [
					{ row: 1, status: 'ok', title: 'A', amount: 1, occurredOn: '2026-11-05' },
					{ row: 2, status: 'invalidDate', title: 'B', amount: 1 }
				]
			} as unknown as Parameters<typeof buildImportReviewVM>[4],
			[],
			'',
			'',
			locale
		);
		const page = text(ImportReviewPanel, { vm, submit: () => {} });
		expect(page).toContain(`2 ${november} → 29 ${november}`);
		expect(page).toContain(`5 ${november}`);
		expect(page).not.toMatch(/\d{4}-\d{2}/);
	});

	it('so are the months an import touched', () => {
		const page = text(ImportSummaryPanel, {
			vm: { imported: 2, skipped: 0, failed: 0, createdCategories: [], months: ['2026-11'] }
		});
		expect(page).toContain(monthAndYear);
		expect(page).not.toContain('2026-11');
	});

	it('so is the date of a receipt, and the form still sends the other one', () => {
		const draft = { merchant: 'Shop', date: '2026-11-05', total: 3, confidence: 1, source: 'ai' };
		const receipts = [receiptEntryVM(0, draft, locale)];
		const props = {
			data: { state: { kind: 'review', vm: { ...newReceiptImportVM(), receipts } } }
		};
		const page = text(ReceiptImportPanel, props);
		expect(page).toContain(`5 ${november}`);
		expect(page).not.toMatch(/\d{4}-\d{2}/);
		expect(render(ReceiptImportPanel as never, { props: props as never }).body).toMatch(
			/name="r0_date"[^>]*value="2026-11-05"/
		);
	});
});
