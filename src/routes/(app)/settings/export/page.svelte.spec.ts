import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);
beforeEach(() => void (app.page.data.locale = 'en'));

const row = (type: string) => ({
	id: type,
	type,
	format: 'CSV',
	status: 'ready',
	createdAt: 'Dec 30, 10:00',
	expiresAt: '',
	canDownload: true
});
const show = (...types: string[]) =>
	render(Page, {
		data: { exports: types.map(row), errorMessage: '', successMessage: '' },
		form: null
	} as never);
const choices = () =>
	[...document.querySelectorAll<HTMLOptionElement>('#export-type option')].map((option) => [
		option.value,
		option.textContent.trim()
	]);

describe('/settings/export', () => {
	it('offers everything the server can export', () => {
		show();
		expect(choices()).toEqual([
			['portfolio', 'Portfolio holdings'],
			['transactions', 'Transactions'],
			['watchlist', 'Watchlist'],
			['insights', 'Insights'],
			['onboardingAnswers', 'Onboarding answers'],
			['financialGoals', 'Goals'],
			['goalContributions', 'Money put towards goals'],
			['moneyPlan', 'Money plan'],
			['all', 'Everything']
		]);
	});

	it('offers it in Portuguese', () => {
		app.page.data.locale = 'pt-PT';
		show();
		expect(choices().slice(4, 8)).toEqual([
			['onboardingAnswers', 'Respostas do questionário inicial'],
			['financialGoals', 'Objetivos'],
			['goalContributions', 'Dinheiro posto de lado para os objetivos'],
			['moneyPlan', 'Plano financeiro']
		]);
	});

	it('names an earlier export the same way', async () => {
		show('goalContributions', 'moneyPlan', 'somethingNew');
		await expect.element(page.getByText('Money put towards goals (CSV)')).toBeVisible();
		await expect.element(page.getByText('Money plan (CSV)')).toBeVisible();
		await expect.element(page.getByText('somethingNew (CSV)')).toBeVisible();
	});
});
