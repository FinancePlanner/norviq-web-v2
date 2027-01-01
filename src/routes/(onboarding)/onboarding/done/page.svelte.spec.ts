import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import portuguese from '#lib/i18n/pt-PT.json';
import Page from './+page.svelte';
import type { PageData } from './$types';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/state', () => app);
vi.mock('$app/navigation', () => ({ afterNavigate: () => undefined }));

const sent: [string | null, Record<string, unknown>][] = [];
function record(event: SubmitEvent) {
	event.preventDefault();
	const form = event.target as HTMLFormElement;
	const fields = Object.fromEntries(new FormData(form, event.submitter));
	sent.push([form.getAttribute('action'), fields]);
}
beforeEach(async () => {
	sent.length = 0;
	app.page.data.locale = 'en';
	await page.viewport(320, 700);
	document.addEventListener('submit', record);
});
afterEach(() => document.removeEventListener('submit', record));

const data = (o: Partial<PageData>) =>
	({
		kind: '',
		holdings: null,
		budget: null,
		next: ['goal', 'budget'],
		waits: false,
		...o
	}) as unknown as PageData;
const show = (o: Partial<PageData> = {}) =>
	render(Page, { data: data(o), form: undefined, params: {} });
const holdings = (count: number, cost: number | null = 8420) =>
	data({
		kind: 'holdings',
		holdings: { count, paid: cost === null ? null : { cost, currency: 'EUR' } }
	});
const budget = (o: object = {}) =>
	data({
		kind: 'budget',
		next: ['goal', 'holding'],
		budget: {
			pay: 2600,
			currency: 'EUR',
			fundamentals: 1300,
			futureYou: 780,
			fun: 520,
			others: false,
			...o
		}
	});
const heading = (name: string) => page.getByRole('heading', { level: 1, name });
const said = () => page.getByRole('main').or(page.elementLocator(document.body)).element();
const text = () => said().textContent.replace(/\s+/g, ' ');

describe('holdings', () => {
	test('are what was paid, in how many', async () => {
		await show(holdings(4));
		await expect.element(heading('Your portfolio is started.')).toBeVisible();
		expect(text()).toContain('You put in €8,420 across 4 holdings');
		expect(text()).toContain('That is what you paid.');
		await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '4');
		expect(page.getByLabelText('Back').query()).toBeNull();
	});

	test('can be one', async () => {
		await show(holdings(1, 8420.5));
		expect(text()).toContain('You put in €8,420.50 across 1 holding That');
	});

	test.each([
		[4, '4 holdings They are in your portfolio.'],
		[1, '1 holding It is in your portfolio.']
	])('without a sum that is certain are how many there are: %d', async (count, figure) => {
		await show(holdings(count, null));
		await expect.element(heading('Your portfolio is started.')).toBeVisible();
		expect(text()).toContain(figure);
		expect(text()).not.toMatch(/You put in|what you paid|€/);
	});

	test('without a figure are saved', async () => {
		await show({ kind: 'holdings' });
		await expect.element(heading('Your holdings are saved.')).toBeVisible();
		expect(text()).not.toMatch(/You put in|what you paid|\d/);
	});
});

describe('a budget', () => {
	test('is what there is for fun, and the two others', async () => {
		await show(budget());
		await expect.element(heading('Your budget is set.')).toBeVisible();
		expect(text()).toContain('For fun this month €520 of €2,600');
		expect(text()).toContain(
			'Fundamentals get €1,300 and Future you gets €780. Record a spend and Norviq counts it against these.'
		);
	});

	test('without fun is the pay', async () => {
		await show(budget({ fun: 0, fundamentals: 1820 }));
		expect(text()).toContain('Take-home pay, a month €2,600');
		expect(text()).toContain('Fundamentals get €1,820');
		expect(text()).not.toMatch(/For fun|€0/);
	});

	test('with other parts does not name two of them', async () => {
		await show(budget({ others: true }));
		expect(text()).toContain('For fun this month €520 of €2,600');
		expect(text()).toContain('Record a spend and Norviq counts it against your budget.');
		expect(text()).not.toContain('Fundamentals');
	});

	test('without figures is there', async () => {
		await show({ kind: 'budget' });
		await expect.element(heading('You already have a budget for this month.')).toBeVisible();
		expect(text()).not.toMatch(/\d/);
	});
});

test('without a first step it says what it always said', async () => {
	await show();
	await expect.element(heading("You're ready")).toBeVisible();
	expect(text()).toContain('Open the dashboard to see your portfolio, spending and goals.');
});

test('the main button leaves, and the others say where to', async () => {
	await show({ next: ['budget', 'goal'] });
	await page.getByRole('button', { name: 'Go to Today' }).click();
	await page.getByRole('button', { name: 'Set a budget Enter your monthly take-home pay' }).click();
	await page.getByRole('button', { name: 'Set a goal' }).click();
	const first = await render(Page, {
		data: data({ next: ['goal', 'holding'] }),
		form: undefined,
		params: {}
	});
	await first.getByRole('button', { name: 'Add a holding' }).click();
	const complete = '/onboarding/complete';
	expect(sent).toEqual([
		[complete, {}],
		[complete, { to: '/expenses' }],
		[complete, { to: '/goals/setup' }],
		[complete, { to: '/portfolio' }]
	]);
});

test('with a page set aside the only way is on', async () => {
	await show({ waits: true });
	await expect.element(page.getByRole('button', { name: 'Continue' })).toBeVisible();
	expect(page.getByRole('button').elements()).toHaveLength(1);
	expect(page.getByText('Next, if you like').query()).toBeNull();
});

test('every target is 44 pixels, and nothing is wider than a small phone', async () => {
	const { container } = await show(budget({ pay: 999999999.99, fun: 199999999.99 }));
	const targets = container.querySelectorAll('button');
	expect(targets).toHaveLength(3);
	for (const target of targets)
		expect(target.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
	expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
});

test('everything is in Portuguese', async () => {
	app.page.data.locale = 'pt-PT';
	const known = new Set(Object.values(portuguese));
	for (const shown of [
		data({}),
		data({ kind: 'holdings', waits: true }),
		holdings(1),
		holdings(4),
		holdings(1, null),
		holdings(4, null),
		budget(),
		budget({ fun: 0 }),
		budget({ others: true }),
		data({ kind: 'budget' })
	]) {
		const { container, unmount } = await show(shown);
		const found = [document.title.replace(/ - Norviq$/, '')];
		const nodes = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
		while (nodes.nextNode()) found.push(nodes.currentNode.nodeValue!.trim());
		expect(found.length).toBeGreaterThan(5);
		const unknown = found.filter(
			(one) =>
				/\p{L}{2}/u.test(one) &&
				!known.has(one) &&
				!known.has(one.replace(/\d[\d\s,]*€/g, '%@')) &&
				!known.has(one.replace(/\d+/, '%@')) &&
				!known.has(one.replace(/\d+/, '%d'))
		);
		expect(unknown).toEqual([]);
		await unmount();
	}
});
