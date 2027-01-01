import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import portuguese from '#lib/i18n/pt-PT.json';
import Page from './+page.svelte';
import type { PageProps } from './$types';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/state', () => app);
const navigation = vi.hoisted(() => ({ after: new Set<(n: unknown) => void>() }));
vi.mock('$app/navigation', async () => {
	const { onMount } = await import('svelte');
	return {
		afterNavigate: (callback: (n: unknown) => void) =>
			onMount(() => {
				navigation.after.add(callback);
				return () => navigation.after.delete(callback);
			})
	};
});
/** The forms that were sent, as the browser would send them. */
const sent = vi.hoisted(() => [] as { action: string; fields: [string, unknown][] }[]);
vi.mock('$app/forms', () => ({ enhance: () => {} }));

function record(event: SubmitEvent) {
	event.preventDefault();
	const form = event.target as HTMLFormElement;
	sent.push({
		action: form.getAttribute('action')!,
		fields: [...new FormData(form, event.submitter)]
	});
}

const CURRENCIES = [
	{ value: 'EUR', label: 'Euro (EUR)' },
	{ value: 'USD', label: 'US Dollar (USD)' },
	{ value: 'GBP', label: 'British Pound (GBP)' }
];
const data = (o: object) =>
	({
		screen: 'welcome',
		goal: '',
		currency: 'EUR',
		storedCurrency: '',
		currencies: CURRENCIES,
		...o
	}) as unknown as PageProps['data'];
const show = (o: object, form: PageProps['form'] = null) =>
	render(Page, { data: data(o), form, params: {} });

const arrive = async (type: string) => {
	await tick();
	for (const callback of navigation.after) callback({ type });
	await tick();
};
const heading = (name: string) => page.getByRole('heading', { level: 1, name });
const press = (keys: string) => userEvent.keyboard(keys);

beforeEach(async () => {
	sent.length = 0;
	navigation.after.clear();
	app.page.data.locale = 'en';
	await page.viewport(390, 844);
	document.addEventListener('submit', record);
});
afterEach(() => document.removeEventListener('submit', record));

describe('with the keyboard only', () => {
	test('a goal is chosen and sent', async () => {
		await show({ screen: 'goal' });
		const goals = page.getByRole('radiogroup', { name: 'What do you want to do first?' });
		await expect.element(goals).toBeVisible();

		await press('{Tab}');
		await expect.element(page.getByRole('link', { name: 'Back' })).toHaveFocus();
		await press('{Tab}');
		await expect.element(page.getByRole('radio', { name: 'Save for something' })).toHaveFocus();
		await press('{ArrowDown}');
		await expect
			.element(page.getByRole('radio', { name: 'See where my money goes' }))
			.toBeChecked();
		await press('{Tab}');
		await expect.element(page.getByRole('button', { name: 'Continue' })).toHaveFocus();
		await press('{Enter}');

		expect(sent).toEqual([{ action: '?step=goal', fields: [['goal', 'control_spending']] }]);
	});

	test('what gets in the way is ticked and sent with the currency', async () => {
		await show({ screen: 'about', goal: 'build_wealth' });
		await press('{Tab}{Tab}');
		await expect
			.element(page.getByRole('checkbox', { name: 'My accounts are scattered' }))
			.toHaveFocus();
		await press(' {Tab}{Tab} {Tab}{Tab}');
		await expect.element(page.getByRole('combobox', { name: 'Show my money in' })).toHaveFocus();
		await press('B{Tab}{Enter}');

		expect(sent).toEqual([
			{
				action: '?step=about',
				fields: [
					['pain_points', 'scattered_accounts'],
					['pain_points', 'manual_tracking'],
					['stored_currency', ''],
					['currency', 'GBP']
				]
			}
		]);
	});

	test('skip is its own form', async () => {
		await show({ screen: 'goal' });
		await page.getByRole('button', { name: 'Skip for now' }).click();
		expect(sent).toEqual([{ action: '/onboarding/skip', fields: [['step', 'questions']] }]);
	});
});

test('Back keeps the answers', async () => {
	const screen = await show({ screen: 'goal' });
	await page.getByRole('radio', { name: 'Track my investments' }).click();
	await screen.rerender({ data: data({ screen: 'about', goal: 'track_portfolio' }) });
	await expect.element(heading('What gets in the way today?')).toBeVisible();

	const back = page.getByRole('link', { name: 'Back' });
	await expect.element(back).toHaveAttribute('href', '?step=goal');
	await screen.rerender({ data: data({ screen: 'goal', goal: 'track_portfolio' }) });
	await expect.element(page.getByRole('radio', { name: 'Track my investments' })).toBeChecked();
	await expect.element(back).toHaveAttribute('href', '?step=welcome');
});

test('the heading has the focus after a step, not on the first load', async () => {
	const screen = await show({ screen: 'goal' });
	await arrive('enter');
	expect(document.activeElement).toBe(document.body);

	await screen.rerender({ data: data({ screen: 'about', goal: 'build_wealth' }) });
	await arrive('goto');
	await expect.element(heading('What gets in the way today?')).toHaveFocus();
});

test('a missing choice is announced and belongs to the group', async () => {
	const screen = await show({ screen: 'goal' });
	const goals = page.getByRole('radiogroup');
	await expect.element(goals).not.toHaveAttribute('aria-invalid');

	await screen.rerender({ form: { problem: 'Choose one to go on.' } });
	await expect.element(page.getByRole('alert')).toHaveTextContent('Choose one to go on.');
	await expect.element(goals).toHaveAccessibleDescription('Choose one to go on.');
	await expect.element(goals).toHaveAttribute('aria-invalid', 'true');

	await page.getByRole('radio', { name: 'Save for something' }).click();
	expect(page.getByRole('alert').query()).toBeNull();
	await expect.element(goals).not.toHaveAttribute('aria-invalid');
});

test('the bar says which of the four parts this is', async () => {
	const screen = await show({ screen: 'goal' });
	const bar = page.getByRole('progressbar', { name: 'Setup progress' });
	await expect.element(bar).toHaveAttribute('aria-valuenow', '1');
	await screen.rerender({ data: data({ screen: 'about', goal: 'build_wealth' }) });
	await expect.element(bar).toHaveAttribute('aria-valuenow', '2');
	await expect.element(bar).toHaveAttribute('aria-valuetext', 'Step 2 of 4');
	await screen.rerender({ data: data({ screen: 'welcome' }) });
	await expect.element(heading('Welcome to Norviq')).toBeVisible();
	expect(bar.query()).toBeNull();
});

test('every target is 44 pixels, and nothing is wider than a small phone', async () => {
	await page.viewport(320, 700);
	const screen = await show({ screen: 'welcome' });
	for (const shown of ['welcome', 'goal', 'about']) {
		await screen.rerender({ data: data({ screen: shown, goal: 'build_wealth' }) });
		const targets = screen.container.querySelectorAll('a, button, select, label:has(input)');
		expect(targets.length).toBeGreaterThan(1);
		for (const target of targets)
			expect(target.getBoundingClientRect().height, target.textContent).toBeGreaterThanOrEqual(44);
		const { scrollWidth, clientWidth } = document.documentElement;
		expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
	}
});

test('everything is in Portuguese', async () => {
	app.page.data.locale = 'pt-PT';
	const english = new Set(Object.keys(portuguese));
	const screen = await show({ screen: 'welcome' });
	for (const shown of ['welcome', 'goal', 'about']) {
		await screen.rerender({ data: data({ screen: shown, currencies: [] }) });
		const text = screen.container.innerText.split('\n').filter((line) => line.trim());
		expect(text.length).toBeGreaterThan(3);
		expect(text.filter((line) => english.has(line.trim()))).toEqual([]);
	}
	await expect.element(heading('O que atrapalha hoje?')).toBeVisible();
});
