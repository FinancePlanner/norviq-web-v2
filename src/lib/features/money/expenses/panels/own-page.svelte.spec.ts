import type { Component } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import EditPage from '../../../../../routes/(app)/expenses/[id]/edit/+page.svelte';
import CategoryPage from '../../../../../routes/(app)/expenses/category/+page.svelte';
import PartnerPage from '../../../../../routes/(app)/expenses/partner/+page.svelte';
import PlanItemPage from '../../../../../routes/(app)/expenses/plan-item/+page.svelte';
import PlanItemEditPage from '../../../../../routes/(app)/expenses/plan-item/[id]/+page.svelte';
import RecordPage from '../../../../../routes/(app)/expenses/record/+page.svelte';
import RecurringPage from '../../../../../routes/(app)/expenses/recurring/+page.svelte';
import RecurringEditPage from '../../../../../routes/(app)/expenses/recurring/[id]/+page.svelte';
import SalaryPage from '../../../../../routes/(app)/expenses/salary/+page.svelte';
import { closeDialog } from '#lib/components/norviq/tui/dialog/index.js';
import CategoryPanel from './CategoryPanel.svelte';
import EditExpensePanel from './EditExpensePanel.svelte';
import PartnerPanel from './PartnerPanel.svelte';
import PlanItemPanel from './PlanItemPanel.svelte';
import RecordExpensePanel from './RecordExpensePanel.svelte';
import RecurringTemplatePanel from './RecurringTemplatePanel.svelte';
import SalaryPanel from './SalaryPanel.svelte';

vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$app/navigation', () => ({ goto: () => Promise.resolve() }));
vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
vi.mock('#lib/components/norviq/tui/dialog/index.js', { spy: true });

const BACK = '/expenses?month=2026-11';
const vm = {
	monthQuery: '2026-11',
	action: '/expenses/1/edit',
	title: '',
	name: '',
	displayName: '',
	pillar: 'fun',
	savedPillar: 'fun',
	categories: [],
	currencies: [],
	shares: [],
	splitMode: 'personal',
	budget: null,
	error: ''
};
const FORMS: [string, unknown, unknown, object][] = [
	['Salary & pillar targets', SalaryPage, SalaryPanel, {}],
	['Add plan item', PlanItemPage, PlanItemPanel, {}],
	['Edit plan item', PlanItemEditPage, PlanItemPanel, { isEdit: true, itemID: 'i1' }],
	['Record spend', RecordPage, RecordExpensePanel, {}],
	['Add category', CategoryPage, CategoryPanel, {}],
	['Household partner', PartnerPage, PartnerPanel, {}],
	['Add recurring expense', RecurringPage, RecurringTemplatePanel, {}],
	['Edit recurring expense', RecurringEditPage, RecurringTemplatePanel, { isEdit: true }],
	['Edit expense', EditPage, EditExpensePanel, {}]
];
const show = (component: unknown, props: object) =>
	render(component as Component, props as Record<string, never>);
const title = (level: number, name: string) =>
	page.getByRole('heading', { level, name, exact: true });
const close = page.getByRole('button', { name: 'Close', exact: true });

describe.each(FORMS)('%s', (name, Page, Panel, over) => {
	it('as a page of its own: its title is the h1 and Cancel leads back', async () => {
		show(Page, { data: { vm: { ...vm, ...over }, backURL: BACK }, form: null, params: {} });
		await expect.element(title(1, name)).toBeVisible();
		expect(title(2, name).elements()).toEqual([]);
		await expect
			.element(page.getByRole('link', { name: 'Cancel', exact: true }))
			.toHaveAttribute('href', BACK);
		expect(page.getByRole('button', { name: 'Cancel', exact: true }).elements()).toEqual([]);
		// There is no dialog to close.
		expect(close.elements()).toEqual([]);
	});

	it('in the dialog of Budget: an h2, and Cancel and × close it', async () => {
		vi.mocked(closeDialog).mockClear();
		show(Panel, { vm: { ...vm, ...over } });
		await expect.element(title(2, name)).toBeVisible();
		expect(title(1, name).elements()).toEqual([]);
		expect(page.getByRole('link', { name: 'Cancel' }).elements()).toEqual([]);
		await page.getByRole('button', { name: 'Cancel', exact: true }).click();
		await close.click();
		expect(vi.mocked(closeDialog).mock.calls).toEqual([
			['expense-action-dialog'],
			['expense-action-dialog']
		]);
	});
});
