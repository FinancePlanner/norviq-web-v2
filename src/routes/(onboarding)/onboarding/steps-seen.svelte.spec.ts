import { tick, type Component } from 'svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { page as browser } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { capture } from '#lib/analytics/index.js';
import Budget from './budget/+page.svelte';
import Done from './done/+page.svelte';
import Holdings from './import/+page.svelte';
import Csv from './import/csv/+page.svelte';
import Manual from './import/manual/+page.svelte';
import Paywall from './paywall/+page.svelte';
import Questionnaire from './questionnaire/+page.svelte';

vi.mock('#lib/analytics/index.js', () => ({ capture: vi.fn<() => void>() }));
vi.mock('#lib/billing-client.js', () => ({ billingPage: () => () => {} }));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/navigation', () => ({ afterNavigate: () => {} }));
vi.mock('$app/forms', () => ({ enhance: () => {} }));

beforeEach(() => vi.mocked(capture).mockClear());

const AnyPage = (page: unknown) => page as Component<Record<string, unknown>>;
const show = async (page: unknown, loaded: object, answer: object | null = null) => {
	const shown = render(AnyPage(page), { data: loaded, form: answer, params: {} });
	await tick();
	return {
		/** What a new load or an answer to a form brings. */
		async update(data: object, form: object | null = null) {
			await shown.rerender({ data, form, params: {} });
			await tick();
		}
	};
};
/** Every event so far, with all that was sent along. */
const sent = () => vi.mocked(capture).mock.calls;
const seen = (...steps: string[]) => steps.map((step) => ['onboarding_step_viewed', { step }]);

const questions = (screen: string) => ({
	screen,
	goal: '',
	currency: 'EUR',
	storedCurrency: '',
	currencies: [{ value: 'EUR', label: 'Euro (EUR)' }]
});
const paywall = {
	roomy: true,
	vm: {
		revenueCatAPIKey: '',
		appUserId: '',
		canWebCheckout: false,
		appStoreURL: '',
		planOptions: []
	}
};
const csv = (open: boolean) => ({ open, providers: [], provider: '', portfolioListId: '' });
const manual = (open: boolean) => ({
	open,
	vm: {
		category: 'stock',
		buyDate: '2026-01-02',
		rows: [{ symbol: '', shares: '', buyPrice: '' }],
		error: '',
		added: false
	}
});

describe('each screen is counted by its name alone', () => {
	test.each([
		['welcome', Questionnaire, questions('welcome')],
		['goal', Questionnaire, questions('goal')],
		['about', Questionnaire, questions('about')],
		['plans', Paywall, paywall],
		['holdings', Holdings, {}],
		['holdings_csv', Csv, csv(true)],
		['holdings_manual', Manual, manual(true)],
		['pay', Budget, { screen: 'pay', currency: 'EUR' }],
		['result', Done, { kind: '', next: [], waits: false }]
	])('%s', async (step, page, data) => {
		await show(page, data);
		expect(sent()).toEqual(seen(step));
	});

	test('split', async () => {
		const data = { screen: 'pay', currency: 'EUR' };
		await show(Budget, data, { screen: 'split', pay: '2000', currency: 'EUR' });
		expect(sent()).toEqual(seen('split'));
	});
});

test('going on and going Back each count the screen shown', async () => {
	const page = await show(Questionnaire, questions('welcome'));
	await page.update(questions('goal'));
	await page.update(questions('about'));
	await page.update(questions('goal'));
	expect(sent()).toEqual(seen('welcome', 'goal', 'about', 'goal'));
});

test('a problem with an answer does not count the screen again', async () => {
	const page = await show(Questionnaire, questions('goal'));
	await page.update(questions('goal'), { problem: 'Choose one to go on.' });
	expect(sent()).toEqual(seen('goal'));
});

test('the pay and the split are counted as one answers the other, and not when one is refused', async () => {
	const data = { screen: 'pay', currency: 'EUR' };
	const page = await show(Budget, data);
	await page.update(data, { screen: 'pay', pay: '', wrong: 'pay', problem: 'x', currency: 'EUR' });
	await browser.getByLabelText('Take-home pay, a month').fill('2000');
	await page.update(data, { screen: 'split', pay: '2000', currency: 'EUR' });
	await page.update(data, {
		screen: 'split',
		pay: '2000',
		wrong: 'split',
		problem: 'x',
		currency: 'EUR'
	});
	await page.update(data, { screen: 'pay', pay: '2000', currency: 'EUR' });
	expect(sent()).toEqual(seen('pay', 'split', 'pay'));
});

test.each([
	['holdings_csv', Csv, csv],
	['holdings_manual', Manual, manual]
])('%s is counted once, whatever is loaded again', async (step, page, data) => {
	const shown = await show(page, data(true));
	await shown.update(data(true));
	await shown.update(data(false));
	expect(sent()).toEqual(seen(step));
});

test.each([
	['CSV', Csv, csv(false)],
	['manual', Manual, manual(false)]
])('the %s page counts nothing once onboarding is long over', async (_, page, data) => {
	await show(page, data);
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
	expect(sent()).toEqual([]);
});

test('a page the browser brings back from its cache is seen again', async () => {
	await show(Paywall, paywall);
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
	expect(sent()).toEqual(seen('plans'));
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
	expect(sent()).toEqual(seen('plans', 'plans'));
});
