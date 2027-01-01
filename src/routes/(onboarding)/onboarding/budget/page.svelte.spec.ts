import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import type { BudgetAnswer } from '#lib/features/auth-onboarding/onboarding/budget.server.js';
import portuguese from '#lib/i18n/pt-PT.json';
import sentences from '#lib/i18n/pt-PT-patterns.json';
import Page from './+page.svelte';
import type { PageProps } from './$types';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/state', () => app);
vi.mock('$app/navigation', () => ({ afterNavigate: () => undefined }));
/** What the page does with an answer, by the form that was sent. */
const answers = vi.hoisted(() => [] as ((type: string) => Promise<unknown>)[]);
vi.mock('$app/forms', () => ({
	enhance: (
		form: HTMLFormElement,
		submit: (input: object) => Promise<(options: object) => Promise<void>>
	) =>
		form.addEventListener('submit', () => {
			const after = submit({ formElement: form, cancel: () => undefined });
			answers.push(async (type) => {
				const update = vi.fn<(options: object) => Promise<void>>(() => Promise.resolve());
				await (
					await after
				)({ result: { type }, update });
				return update.mock.calls[0][0];
			});
		})
}));

/** The forms that were sent, as the browser would send them. */
const sent: { action: string | null; fields: Record<string, unknown> }[] = [];
function record(event: SubmitEvent) {
	event.preventDefault();
	const form = event.target as HTMLFormElement;
	const fields = Object.fromEntries(new FormData(form, event.submitter));
	sent.push({ action: form.getAttribute('action'), fields });
}

const data = (screen: string, currency = 'EUR') =>
	({ screen, currency }) as unknown as PageProps['data'];
const answer = (o: Partial<BudgetAnswer>) =>
	({
		screen: 'split',
		pay: '2,600',
		currency: 'EUR',
		shares: { fundamentals: '', futureYou: '', fun: '' },
		...o
	}) as unknown as PageProps['form'];
const show = (screen: string, form: PageProps['form'] = null, currency?: string) =>
	render(Page, { data: data(screen, currency), form, params: {} });
const FULL = { fundamentals: '50', futureYou: '30', fun: '20' };

const pay = () => page.getByRole('textbox', { name: 'Take-home pay, a month' });
const share = (name: string) => page.getByRole('textbox', { name, exact: true });
const next = () => page.getByRole('button', { name: 'Continue' });
const press = (keys: string) => userEvent.keyboard(keys);

beforeEach(async () => {
	sent.length = 0;
	answers.length = 0;
	app.page.data.locale = 'en';
	await page.viewport(390, 844);
	document.addEventListener('submit', record);
});
afterEach(() => {
	document.removeEventListener('submit', record);
	vi.useRealTimers();
});

describe('the pay', () => {
	test('is typed and sent with its currency, also when the rest was typed before', async () => {
		await show('pay', answer({ screen: 'pay', pay: '', shares: { ...FULL, fun: '19' } }));
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'What do you take home each month?' }))
			.toBeVisible();
		await press('{Tab}');
		await expect.element(pay()).toHaveFocus();
		await press('2.600,50{Enter}');
		expect(sent).toEqual([
			{
				action: '?step=split',
				fields: {
					at: 'pay',
					pay: '2.600,50',
					currency: 'EUR',
					share_fundamentals: '50',
					share_futureYou: '30',
					share_fun: '19'
				}
			}
		]);
	});

	test.each([
		['EUR', '€', 'en', true],
		['CHF', 'CHF', 'en', true],
		['EUR', '€', 'pt-PT', false],
		['USD', 'US$', 'pt-PT', false]
	])('%s is shown as %s in %s', async (currency, symbol, locale, before) => {
		app.page.data.locale = locale;
		const { container } = await show('pay', null, currency);
		const input = container.querySelector('input[name=pay]')!;
		const unit = document.getElementById(input.getAttribute('aria-describedby')!)!;
		expect(unit.textContent).toBe(symbol);
		const left = (element: Element) => element.getBoundingClientRect().left;
		expect(left(unit) < left(input)).toBe(before);
	});

	test('has no way back, and a way to leave it out', async () => {
		await show('pay');
		await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
		expect(page.getByLabelText('Back').query()).toBeNull();
		await page.getByRole('button', { name: 'Skip for now' }).click();
		expect(sent).toEqual([{ action: '/onboarding/skip', fields: { step: 'budget' } }]);
	});

	test('what is wrong with it is announced, belongs to it and goes when it is changed', async () => {
		const screen = await show('pay');
		await screen.rerender({
			form: answer({
				screen: 'pay',
				pay: 'a lot',
				wrong: 'pay',
				problem: 'Enter your monthly take-home pay.'
			})
		});
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Enter your monthly take-home pay.');
		await expect.element(pay()).toHaveAttribute('aria-invalid', 'true');
		await expect.element(pay()).toHaveAccessibleDescription(/Enter your monthly take-home pay\./);
		await pay().fill('2600');
		expect(page.getByRole('alert').query()).toBeNull();
		await expect.element(pay()).not.toHaveAttribute('aria-invalid');
	});
});

describe('the split', () => {
	test('starts empty', async () => {
		await show('split', answer({}));
		for (const name of ['Fundamentals', 'Future you', 'Fun'])
			await expect.element(share(name)).toHaveValue('');
		await expect.element(page.getByRole('status')).toHaveTextContent('100% is still left to split');
		expect(document.body.textContent).not.toContain('€0');
	});

	test('the amount beside each percentage follows while it is typed', async () => {
		const { container } = await show('split', answer({}));
		await share('Fundamentals').fill('50');
		await expect.element(page.getByText('€1,300', { exact: true })).toBeVisible();
		await expect.element(share('Fundamentals')).toHaveAccessibleDescription(/€1,300/);
		await share('Fundamentals').fill('33,3');
		await expect.element(page.getByText('€865.80', { exact: true })).toBeVisible();
		await share('Fundamentals').fill('some');
		expect(container.textContent).not.toMatch(/€865|NaN/);
	});

	test('a pay with its own sign is split too', async () => {
		await show('split', answer({ pay: '2600 EUR', shares: FULL }));
		await expect.element(page.getByText('€1,300', { exact: true })).toBeVisible();
	});

	test('each amount is its own share of the pay', async () => {
		const third = { fundamentals: '33.3', futureYou: '33.3', fun: '33.3' };
		await show('split', answer({ shares: third }));
		await expect.element(page.getByRole('status')).toHaveTextContent('All of your €2,600');
		const amounts = ['Fundamentals', 'Future you', 'Fun'].map((name) => {
			const input = share(name).element();
			const [, , amount] = input.getAttribute('aria-describedby')!.split(' ');
			return document.getElementById(amount)!.textContent;
		});
		expect(amounts).toEqual(['€865.80', '€865.80', '€865.80']);
	});

	test('what is left changes at once, and is announced later and only once', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		await show('split', answer({ shares: { ...FULL, fun: '' } }));
		const fun = share('Fun').element() as HTMLInputElement;
		const seen = document.getElementById(fun.getAttribute('aria-describedby')!.split(' ').at(-1)!)!;
		const status = page.getByRole('status').element();
		expect(seen.textContent).toBe('20% is still left to split.');

		fun.value = '20';
		fun.dispatchEvent(new Event('input', { bubbles: true }));
		await tick();
		expect(seen.textContent).toBe('All of your €2,600 is split.');
		expect(status.textContent).toBe('20% is still left to split.');
		vi.advanceTimersByTime(600);
		await tick();
		expect(status.textContent).toBe('All of your €2,600 is split.');

		// One of them is seen, the other one is read.
		expect(seen.getBoundingClientRect().height).toBeGreaterThan(10);
		expect(seen.getAttribute('aria-hidden')).toBe('true');
		expect(status.getBoundingClientRect().height).toBeLessThanOrEqual(1);
		await expect.element(share('Fun')).toHaveAccessibleDescription(/All of your €2,600 is split\./);
	});

	test('the total is said after a pause, not with every key', async () => {
		await show('split', answer({ shares: { ...FULL, fun: '' } }));
		const status = page.getByRole('status');
		const said: string[] = [];
		const element = status.element();
		new MutationObserver(() => said.push(element.textContent.trim())).observe(element, {
			characterData: true,
			childList: true,
			subtree: true
		});
		await share('Fun').click();
		await press('20');
		await expect.element(status).toHaveTextContent('All of your €2,600 is split.');
		expect(said).toEqual(['All of your €2,600 is split.']);
	});

	test('Enter goes on, and sends what was typed', async () => {
		await show('split', answer({ shares: { ...FULL, fun: '' } }));
		await share('Fun').click();
		await press('20{Enter}');
		expect(sent).toEqual([
			{
				action: '?step=split',
				fields: {
					at: 'split',
					pay: '2,600',
					currency: 'EUR',
					share_fundamentals: '50',
					share_futureYou: '30',
					share_fun: '20'
				}
			}
		]);
	});

	test('Back is the pay, with all that was typed', async () => {
		await show('split', answer({}));
		await share('Future you').fill('30');
		await page.getByRole('button', { name: 'Back' }).click();
		expect(sent).toEqual([
			{
				action: '?step=pay',
				fields: {
					pay: '2,600',
					currency: 'EUR',
					share_fundamentals: '',
					share_futureYou: '30',
					share_fun: ''
				}
			}
		]);
	});

	test('the way back in the browser keeps what was typed', async () => {
		const screen = await show('pay');
		await pay().fill('2,600');
		await screen.rerender({ data: data('split'), form: answer({}) });
		await share('Fun').fill('20');
		await screen.rerender({ data: data('pay'), form: null });
		await expect.element(pay()).toHaveValue('2,600');
		await screen.rerender({ data: data('split'), form: null });
		await expect.element(share('Fun')).toHaveValue('20');
	});

	test('without a pay there is nothing to split, and typing one does not skip ahead', async () => {
		await show('split');
		await pay().click();
		await press('2600');
		await expect.element(pay()).toHaveValue('2600');
		expect(sent).toEqual([]);
		await press('{Enter}');
		expect(sent).toMatchObject([{ fields: { at: 'pay', pay: '2600' } }]);
	});

	test('the amounts stay in their row', async () => {
		app.page.data.locale = 'pt-PT';
		await page.viewport(390, 844);
		const third = { fundamentals: '33,3', futureYou: '33,3', fun: '33,3' };
		const { container } = await show('split', answer({ currency: 'USD', shares: third }));
		for (const row of container.querySelectorAll('li')) {
			const amount = row.querySelector('.share small')!;
			expect(amount.textContent).toContain('US$');
			expect(amount.scrollWidth).toBeLessThanOrEqual(amount.clientWidth);
		}
	});

	test.each([
		['19', '1% is still left to split.'],
		['21', 'That is 1% too much.'],
		['19,5', '0.5% is still left to split.'],
		['some', 'Enter valid percentage splits for each pillar.']
	])('a last part of %s', async (fun, text) => {
		await show('split', answer({ shares: { ...FULL, fun }, wrong: 'split' }));
		await expect.element(page.getByRole('alert')).toHaveTextContent(text);
		await expect.element(share('Fun')).toHaveAttribute('aria-invalid', 'true');
		await expect.element(share('Fun')).toHaveAccessibleDescription(new RegExp(text));
		await share('Fun').fill('20');
		expect(page.getByRole('alert').query()).toBeNull();
		await expect.element(page.getByRole('status')).toHaveTextContent('All of your €2,600');
	});

	test('a budget that could not be saved says so', async () => {
		const problem = 'Could not save your budget. Please try again.';
		await show('split', answer({ shares: FULL, problem }));
		await expect.element(page.getByRole('alert')).toHaveTextContent(problem);
		await expect.element(share('Fun')).not.toHaveAttribute('aria-invalid');
	});
});

test('after a refusal the page stays and the field has the focus', async () => {
	const screen = await show('pay');
	await next().click();
	await screen.rerender({
		form: answer({ screen: 'pay', pay: '', wrong: 'pay', problem: 'x' })
	});
	expect(await answers[0]('failure')).toMatchObject({ navigate: false, reset: false });
	await expect.element(pay()).toHaveFocus();
	await next().click();
	expect(await answers[1]('success')).toMatchObject({ navigate: true });
});

test('the heading of the split has the focus, also when the address was already its own', async () => {
	const screen = await show('split');
	await pay().fill('2600');
	await next().click();
	await screen.rerender({ form: answer({ pay: '2600' }) });
	await answers[0]('success');
	await expect
		.element(page.getByRole('heading', { level: 1, name: 'How do you want to split it?' }))
		.toHaveFocus();
});

test('every target is 44 pixels, and nothing is wider than a small phone', async () => {
	await page.viewport(320, 700);
	for (const form of [null, answer({ pay: '999,999,999.99', shares: FULL, wrong: 'split' })]) {
		const screen = await show('pay', form);
		const targets = screen.container.querySelectorAll('button, input:not([type=hidden])');
		expect(targets.length).toBeGreaterThan(2);
		for (const target of targets) {
			const { width, height } = (target.closest('.pay') ?? target).getBoundingClientRect();
			expect(Math.min(width, height), target.outerHTML).toBeGreaterThanOrEqual(44);
		}
		const { scrollWidth, clientWidth } = document.documentElement;
		expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		await screen.unmount();
	}
});

test('everything is in Portuguese', async () => {
	app.page.data.locale = 'pt-PT';
	const known = new Set([...Object.values(portuguese), ...Object.values(sentences)]);
	const problem = 'Could not check whether this month already has a budget. Try again.';
	for (const form of [
		null,
		answer({ screen: 'pay', problem }),
		answer({ screen: 'pay', wrong: 'pay', problem: 'Enter an amount like 2600.' }),
		answer({
			screen: 'pay',
			wrong: 'pay',
			problem: 'The expenses of this month are in USD. Enter your pay in USD too.'
		}),
		answer({ shares: FULL }),
		answer({ shares: { ...FULL, fun: '19' }, wrong: 'split' }),
		answer({ shares: { ...FULL, fun: '21' }, wrong: 'split' }),
		answer({ shares: { ...FULL, fun: 'x' }, wrong: 'split' }),
		answer({ shares: FULL, problem: 'Could not save your budget. Please try again.' })
	]) {
		const screen = await show('pay', form);
		const found = [document.title.replace(/ - Norviq$/, '')];
		const nodes = document.createTreeWalker(screen.container, NodeFilter.SHOW_TEXT);
		while (nodes.nextNode()) found.push(nodes.currentNode.nodeValue!.trim());
		for (const element of screen.container.querySelectorAll('[aria-label]'))
			found.push(element.getAttribute('aria-label')!);
		expect(found.length).toBeGreaterThan(5);
		const unknown = found.filter(
			(text) =>
				/\p{L}{2}/u.test(text) &&
				!known.has(text) &&
				!known.has(text.replace(/\d[\d\s,]*[€%]/, '%@')) &&
				!known.has(text.replaceAll(/2600|USD/g, '%@'))
		);
		expect(unknown).toEqual([]);
		await screen.unmount();
	}
});
