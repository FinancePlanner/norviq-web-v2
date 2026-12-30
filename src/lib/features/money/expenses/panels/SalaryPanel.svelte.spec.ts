import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { SalaryFormVM } from '../vm.js';
import SalaryPanel from './SalaryPanel.svelte';

// The enhance callback is handed over here, so a test can answer the save.
type Answer = (input: { result: unknown }) => Promise<void>;
const forms = vi.hoisted(() => ({ submit: null as null | ((input: unknown) => Promise<Answer>) }));
vi.mock('$app/forms', () => ({
	enhance: (_: HTMLFormElement, submit: (input: unknown) => Promise<Answer>) => {
		forms.submit = submit;
	}
}));
vi.mock('$app/navigation', () => ({ goto: () => Promise.resolve() }));
const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const vm: SalaryFormVM = {
	monthQuery: '2026-12',
	snapshotID: '',
	salary: '2000.00',
	storedSalary: '2000.00',
	shares: [],
	currency: 'USD',
	storedCurrency: 'USD',
	currencies: [
		{ value: 'USD', label: 'US Dollar (USD)' },
		{ value: 'EUR', label: 'Euro (EUR)' }
	],
	error: ''
};
const sentence =
	'Amounts stay as they are and are not converted. This also applies to this month’s expenses.';
const currency = () => page.getByRole('combobox', { name: 'Currency' });
const hidden = () => document.querySelector<HTMLInputElement>('[name="currency_stored"]')?.value;

async function answer(result: unknown) {
	const form = document.querySelector('form')!;
	const done = await forms.submit!({
		formElement: form,
		submitter: null,
		cancel: () => {},
		action: new URL(form.action),
		formData: new FormData(form),
		controller: new AbortController()
	});
	await done({ result });
}

beforeEach(() => {
	app.page.data.locale = 'en';
});

describe('the currency of the salary form', () => {
	it('says that nothing is converted while the choice differs from the stored one', async () => {
		render(SalaryPanel, { vm });
		await expect.element(currency()).toHaveValue('USD');
		expect(hidden()).toBe('USD');
		// The live region is there before its text, so that the text is announced.
		const status = page.getByRole('status');
		await expect.element(status).toHaveTextContent('');
		await currency().selectOptions('EUR');
		await expect.element(status).toHaveTextContent(sentence);
		await expect.element(currency()).toHaveAccessibleDescription(sentence);
		await currency().selectOptions('USD');
		await expect.element(status).toHaveTextContent('');
	});

	it('shows the sentence in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		render(SalaryPanel, { vm: { ...vm, currency: 'EUR' } });
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent(
				'Os montantes mantêm-se como estão e não são convertidos. O mesmo se aplica às despesas deste mês.'
			);
	});

	it('keeps what was typed and chosen when the save does not get through', async () => {
		render(SalaryPanel, { vm });
		await page.getByLabelText('Monthly net salary').fill('1800');
		await currency().selectOptions('EUR');
		await answer({ type: 'error', error: {} });
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(page.getByLabelText('Monthly net salary')).toHaveValue(1800);
		await expect.element(currency()).toHaveValue('EUR');
	});

	it('takes the choice from the form the server answers with', async () => {
		render(SalaryPanel, { vm });
		await currency().selectOptions('EUR');
		await answer({
			type: 'failure',
			status: 400,
			data: { vm: { ...vm, currency: 'EUR', error: 'Choose a valid currency.' } }
		});
		await expect.element(currency()).toHaveValue('EUR');
		await expect.element(page.getByRole('status')).toHaveTextContent(sentence);
	});

	it('has no currency when the stored one is not known', async () => {
		render(SalaryPanel, { vm: { ...vm, currency: '', storedCurrency: '', currencies: [] } });
		await expect.element(page.getByLabelText('Monthly net salary')).toBeVisible();
		await expect.element(currency()).not.toBeInTheDocument();
	});
});

describe('the salary the form was filled with', () => {
	const shown = () => document.querySelector<HTMLInputElement>('[name="salary_stored"]')?.value;

	it('is posted unchanged, and follows the server’s answer', async () => {
		render(SalaryPanel, { vm: { ...vm, currencies: [] } });
		await page.getByLabelText('Monthly net salary').fill('1800');
		expect(shown()).toBe('2000.00');
		await answer({
			type: 'failure',
			status: 400,
			data: { vm: { ...vm, salary: '1800', storedSalary: '' } }
		});
		await expect.poll(shown).toBe('');
	});
});

describe('the pillar shares', () => {
	const row = { key: 'Side_trips', label: 'Side trips', hint: '', value: '33.3', stored: '33.3' };
	const field = () => page.getByLabelText('Side trips share percent');
	const shown = () => document.querySelector<HTMLInputElement>('[name="stored_share_Side_trips"]');

	it('takes decimals, and posts what it was filled with', async () => {
		render(SalaryPanel, { vm: { ...vm, currencies: [], shares: [row] } });
		await expect.element(field()).toHaveValue(33.3);
		await field().fill('12.75');
		expect(
			document.querySelector<HTMLInputElement>('[name="share_Side_trips"]')!.validity.valid
		).toBe(true);
		expect(shown()?.value).toBe('33.3');
	});
});
