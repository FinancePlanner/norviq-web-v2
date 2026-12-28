import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { EditExpenseFormVM } from '../vm.js';
import EditExpensePanel from './EditExpensePanel.svelte';

// The enhance callback is handed over here, so a test can answer the save.
type Answer = (input: { result: unknown }) => Promise<void>;
const forms = vi.hoisted(() => ({ submit: null as null | ((input: unknown) => Promise<Answer>) }));
vi.mock('$app/forms', () => ({
	enhance: (_: HTMLFormElement, submit: (input: unknown) => Promise<Answer>) => {
		forms.submit = submit;
	}
}));
vi.mock('$app/navigation', () => ({ goto: () => Promise.resolve() }));
vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const CATEGORY = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const vm: EditExpenseFormVM = {
	action: '/expenses/1/edit?on=2026-12-20&month=2026-12',
	title: 'Hotel',
	amount: '92.34',
	date: '2026-12-20',
	pillar: 'fun',
	savedPillar: 'fun',
	categories: [{ id: CATEGORY, name: 'Travel', pillarKey: 'fun', pillarLabel: 'Fun' }],
	selectedCategory: CATEGORY,
	notes: 'Two nights',
	splitMode: 'personal',
	userSharePercent: '100',
	hasPartner: false,
	missing: false,
	error: ''
};
const posted = () => Object.fromEntries(new FormData(document.querySelector('form')!));

describe('Edit expense', () => {
	it('starts with the saved expense', async () => {
		await render(EditExpensePanel, { vm });
		expect(posted()).toEqual({
			title: 'Hotel',
			amount: '92.34',
			occurred_on: '2026-12-20',
			pillar: 'fun',
			category_id: CATEGORY,
			notes: 'Two nights'
		});
		expect(document.querySelector('form')?.getAttribute('action')).toBe(vm.action);
	});

	it('offers the saved custom pillar after another one was tried', async () => {
		await render(EditExpensePanel, { vm: { ...vm, savedPillar: 'pets' } });
		expect(posted().pillar).toBe('fun');
		await page.getByLabelText('Pillar').selectOptions('pets');
		expect(posted().pillar).toBe('pets');
	});

	it('keeps a custom pillar, and offers the split to a member with a partner', async () => {
		await render(EditExpensePanel, {
			vm: {
				...vm,
				pillar: 'pets',
				savedPillar: 'pets',
				hasPartner: true,
				splitMode: 'shared',
				userSharePercent: '40'
			}
		});
		expect(posted()).toMatchObject({
			pillar: 'pets',
			split_mode: 'shared',
			user_share_percent: '40'
		});
	});

	it('shows what was typed and the reason after a failed save', async () => {
		await render(EditExpensePanel, { vm });
		const answer = await forms.submit!({
			formElement: document.querySelector('form'),
			submitter: null
		});
		const next = { ...vm, title: 'Typed', error: 'Could not save expense. Try again.' };
		await answer({ result: { type: 'failure', status: 400, data: { vm: next } } });
		await expect.element(page.getByRole('alert')).toHaveTextContent('Could not save expense');
		expect(posted().title).toBe('Typed');
	});

	it('has no form for an expense that is gone, and a way back from its own page', async () => {
		await render(EditExpensePanel, {
			vm: { ...vm, missing: true, error: 'We couldn’t find this expense.' },
			backURL: '/expenses?month=2026-12'
		});
		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(document.querySelector('form')).toBeNull();
		await expect
			.element(page.getByRole('link', { name: 'Back' }))
			.toHaveAttribute('href', '/expenses?month=2026-12');
	});
});
