import { tick } from 'svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

/** A form that is being sent, answered by hand. */
interface Sent {
	action: string | null;
	fields: Record<string, FormDataEntryValue>;
	answer: (result: object, update?: () => Promise<void>) => Promise<void>;
}
const forms = vi.hoisted(() => ({ sent: [] as unknown[] }));
vi.mock('$app/forms', () => ({
	enhance(form: HTMLFormElement, submit: (input: unknown) => Promise<unknown>) {
		form.addEventListener('submit', (event) => {
			event.preventDefault();
			const formData = new FormData(form, event.submitter);
			let cancelled = false;
			const after = submit({ formElement: form, formData, cancel: () => (cancelled = true) });
			if (cancelled) return;
			forms.sent.push({
				action: form.getAttribute('action'),
				fields: Object.fromEntries(formData),
				answer: async (result: unknown, update = async () => {}) =>
					((await after) as (options: unknown) => Promise<void>)({ result, update })
			});
		});
	}
}));
const sent = forms.sent as Sent[];

const GROWTH = '44444444-4444-4444-8444-444444444444';
const base = {
	kind: 'goal',
	currency: 'EUR',
	currencies: [
		{ value: 'EUR', label: 'Euro (EUR)' },
		{ value: 'USD', label: 'US Dollar (USD)' }
	],
	portfolios: [
		{ id: GROWTH, name: 'Growth' },
		{ id: '55555555-5555-4555-8555-555555555555', name: 'Income' }
	],
	parkedLimit: null,
	emergencyPrice: 8238,
	today: '2026-12-31'
};

async function show(change: object = {}, form: unknown = null) {
	const screen = await render(Page, { data: { ...base, ...change }, form } as never);
	await expect.element(button(/^Add this|^Adicionar est/)).toBeVisible();
	return { ...screen, text: () => words(screen.container) };
}
type Screen = Awaited<ReturnType<typeof show>>;
const words = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();
const field = (name: string | RegExp) =>
	typeof name === 'string' ? page.getByLabelText(name, { exact: true }) : page.getByLabelText(name);
const button = (name: string | RegExp) =>
	page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
const link = (name: string) => page.getByRole('link', { name, exact: true });
const choose = (name: string) => page.getByText(name, { exact: true }).click();
/** What a screen reader says after the name of a field. */
const described = (name: string) =>
	(field(name).element().getAttribute('aria-describedby') ?? '')
		.split(' ')
		.filter(Boolean)
		.map((id) => words(document.getElementById(id)!))
		.join(' ');

/** Leaves the field with a text that is no number. */
async function mistype(name: string) {
	await field(name).clear();
	await field(name).click();
	// Not at once: Svelte clears a number field that gets two keys in one tick.
	for (const key of '2e') {
		await userEvent.keyboard(key);
		await tick();
	}
}

async function refuse(screen: Screen, at: number, problem: string) {
	const data = { problem };
	await sent[at].answer({ type: 'failure', data }, () => screen.rerender({ form: data } as never));
	await tick();
}

beforeEach(async () => {
	app.page.data.locale = 'en';
	sent.length = 0;
	await page.viewport(1280, 900);
});

describe('starts with', () => {
	test('savings, a year from the day of the server, in the currency of the plan', async () => {
		const { text } = await show();
		await expect.element(page.getByRole('heading', { level: 1, name: 'New goal' })).toBeVisible();
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'What will it cost, and when?' }))
			.toBeVisible();
		await expect.element(field('Name')).toHaveValue('');
		await expect.element(field('Price')).toHaveValue(null);
		await expect.element(field('Saved so far')).toHaveValue(0);
		await expect.element(field('By')).toHaveValue('2027-12-31');
		await expect.element(field('Currency')).toHaveValue('EUR');
		await expect.element(page.getByRole('radio', { name: 'Savings' })).toBeChecked();
		await expect.element(field('Interest, a year')).toHaveValue(0);
		await expect.element(field('Portfolio')).not.toBeInTheDocument();
		expect(described('By')).toBe('Not sure? A year from now is a good start.');
		expect(described('Price')).toBe('EUR');
		await expect.element(link('Add a debt')).toHaveAttribute('href', '/goals/new?kind=debt');
		await expect.element(link('Goals')).toHaveAttribute('href', '/goals');
		expect(text()).not.toMatch(/parked|a month/);
	});

	test('an emergency fund of three months', async () => {
		await show({ kind: 'emergency' });
		await expect.element(field('Name')).toHaveValue('Emergency fund');
		await expect.element(field('Price')).toHaveValue(8238);
		expect(described('Price')).toBe('EUR Three months of what you spend.');
		await field('Price').fill('9000');
		expect(described('Price')).toBe('EUR');
		await field('Price').fill('8238');
		expect(described('Price')).toBe('EUR Three months of what you spend.');
		await field('Currency').selectOptions('USD');
		expect(described('Price')).toBe('USD');
	});

	test('an emergency fund without a price when the spending is not known', async () => {
		const { text } = await show({ kind: 'emergency', emergencyPrice: null });
		await expect.element(field('Price')).toHaveValue(null);
		expect(text()).not.toContain('Three months');
	});

	test('a debt', async () => {
		const { text } = await show({ kind: 'debt' });
		await expect.element(page.getByRole('heading', { level: 1, name: 'Add a debt' })).toBeVisible();
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'What do you owe?' }))
			.toBeVisible();
		for (const name of ['Balance', 'Interest, a year', 'Smallest payment allowed'])
			await expect.element(field(name)).toHaveValue(null);
		await expect.element(field('Clear it by')).toHaveValue('2027-12-31');
		expect(described('Smallest payment allowed')).toBe(
			'EUR Already in your monthly spending, so it is not counted twice.'
		);
		await expect.element(page.getByRole('radio')).not.toBeInTheDocument();
		await expect.element(link('Add a debt')).not.toBeInTheDocument();
		expect(text()).not.toMatch(/Saved so far|Price/);
	});

	test('no currency when the plan did not load', async () => {
		await show({ currency: null });
		await expect.element(field('Currency')).toHaveValue('');
		await expect.element(field('Currency')).toHaveDisplayValue('Choose a currency');
		expect(described('Price')).toBe('');
	});

	test('another form when the address changes', async () => {
		const screen = await show();
		await field('Name').fill('Boat');
		await screen.rerender({ data: { ...base, kind: 'debt' } } as never);
		await expect.element(field('Balance')).toBeVisible();
		await expect.element(field('Name')).toHaveValue('');
	});
});

describe('sends', () => {
	test('savings', async () => {
		await show();
		await field('Name').fill('Summer in Japan');
		await field('Price').fill('5000.50');
		await field('Saved so far').fill('250');
		await field('Interest, a year').fill('2.5');
		await button('Add this goal').click();
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ action: '?/create' });
		expect(sent[0].fields).toEqual({
			kind: 'savings',
			goalType: 'custom',
			name: 'Summer in Japan',
			targetAmount: '5000.50',
			startingCapital: '250',
			baseCurrency: 'EUR',
			targetDate: '2027-12-31',
			interest: '2.5',
			status: 'active'
		});
	});

	test('an emergency fund as one', async () => {
		await show({ kind: 'emergency' });
		await button('Add this goal').click();
		expect(sent[0].fields).toMatchObject({
			kind: 'savings',
			goalType: 'emergency_fund',
			name: 'Emergency fund',
			targetAmount: '8238'
		});
	});

	test('invested money', async () => {
		await show();
		await field('Name').fill('New kitchen');
		await field('Price').fill('20000');
		await choose('Invested');
		await expect.element(field('Portfolio')).toHaveDisplayValue('Choose a portfolio');
		await expect.element(field('Monthly contribution')).toHaveValue(null);
		await field('Portfolio').selectOptions('Income');
		await field('Portfolio share (%)').fill('40');
		await field('Risk profile').selectOptions('Aggressive (8%)');
		await field('Monthly contribution').fill('150');
		await field('Currency').selectOptions('US Dollar (USD)');
		expect(described('Price')).toBe('USD');
		await button('Add this goal').click();
		expect(sent[0].fields).toEqual({
			kind: 'invest',
			goalType: 'custom',
			name: 'New kitchen',
			targetAmount: '20000',
			startingCapital: '0',
			baseCurrency: 'USD',
			targetDate: '2027-12-31',
			portfolioId: base.portfolios[1].id,
			allocationPercentage: '40',
			riskProfile: 'aggressive',
			monthlyContribution: '150',
			status: 'active'
		});
	});

	test('a debt', async () => {
		await show({ kind: 'debt' });
		await field('Name').fill('Credit card');
		await field('Balance').fill('2400');
		await field('Interest, a year').fill('18');
		await field('Smallest payment allowed').fill('60');
		await button('Add this debt').click();
		expect(sent[0].fields).toEqual({
			kind: 'debt',
			goalType: 'custom',
			name: 'Credit card',
			targetAmount: '2400',
			baseCurrency: 'EUR',
			targetDate: '2027-12-31',
			interest: '18',
			debtMinimumPayment: '60',
			status: 'active'
		});
	});

	test('once for two quick presses, and by Enter', async () => {
		await show();
		await field('Name').fill('Boat');
		await userEvent.keyboard('{Enter}');
		(button('Add this goal').element() as HTMLElement).click();
		await userEvent.keyboard('{Enter}');
		expect(sent).toHaveLength(1);
		expect(sent[0].fields).toMatchObject({ name: 'Boat', status: 'active' });
	});
});

describe('to invest', () => {
	test('the amount counts only while the portfolio is empty', async () => {
		await show();
		await choose('Invested');
		expect(described('Starting capital')).toBe(
			'EUR The goal is worth its share of the portfolio. While the portfolio is empty, this amount counts instead. The planned line starts here.'
		);
	});

	test('there has to be a portfolio', async () => {
		const { text } = await show({ portfolios: [] });
		await choose('Invested');
		expect(text()).toContain('To invest for a goal you need a portfolio, and you have none yet.');
		await expect.element(link('Create a portfolio')).toHaveAttribute('href', '/portfolios');
		await expect.element(field('Monthly contribution')).not.toBeInTheDocument();
		await expect.element(field('Portfolio')).not.toBeInTheDocument();
	});

	test('portfolios that did not load are not no portfolios', async () => {
		const { text } = await show({ portfolios: null });
		await choose('Invested');
		expect(text()).toContain('Your portfolios could not be loaded.');
		expect(text()).not.toContain('you have none yet');
	});

	test('what was typed stays when the choice changes and changes back', async () => {
		await show();
		await field('Interest, a year').fill('3');
		await choose('Invested');
		await field('Monthly contribution').fill('90');
		await choose('Savings');
		await expect.element(field('Interest, a year')).toHaveValue(3);
		await choose('Invested');
		await expect.element(field('Monthly contribution')).toHaveValue(90);
	});
});

describe('a refusal', () => {
	const alert = () => page.getByRole('alert');
	const unread = 'Could not read this number. Use digits, and a point for decimals.';
	test.each([
		['Target date must be in the future', 'By'],
		['This currency is not supported', 'Currency'],
		['Enter a name.', 'Name'],
		['Enter what it will cost.', 'Price'],
		['A savings rate must be between 0% and 10%', 'Interest, a year'],
		['Enter an amount, or 0.', 'Saved so far']
	])('%s shows by its field and moves there', async (problem, name) => {
		const screen = await show();
		await field('Name').fill('Boat');
		await field('Price').fill('900');
		await button('Add this goal').click();
		await refuse(screen, 0, problem);
		expect(alert().elements().map(words)).toEqual([problem]);
		expect(described(name)).toContain(problem);
		await expect.element(field(name)).toHaveAttribute('aria-invalid', 'true');
		await expect.element(field(name)).toHaveFocus();
		await expect.element(field('Name')).toHaveValue('Boat');
		await expect.element(field('Price')).toHaveValue(900);
		const other = name === 'Name' ? 'Price' : 'Name';
		await field(other).fill('1');
		expect(described(name), 'another field was changed').toContain(problem);
		if (name === 'Currency') await field(name).selectOptions('USD');
		else await field(name).fill(name === 'By' ? '2028-01-01' : '2');
		await expect.element(alert()).not.toBeInTheDocument();
		await expect.element(field(name)).not.toHaveAttribute('aria-invalid');
	});

	test('about the portfolio shows by the portfolio, and goes with it', async () => {
		const screen = await show();
		await choose('Invested');
		await field('Portfolio').selectOptions('Growth');
		await button('Add this goal').click();
		const problem = 'Active goal allocations for a portfolio cannot exceed 100%';
		await refuse(screen, 0, problem);
		expect(described('Portfolio')).toContain(problem);
		await expect.element(field('Portfolio')).toHaveFocus();
		await expect.element(field('Portfolio')).toHaveValue(GROWTH);
		await choose('Savings');
		await expect.element(alert()).not.toBeInTheDocument();
		await choose('Invested');
		await expect.element(field('Portfolio')).toBeVisible();
		await expect.element(alert()).not.toBeInTheDocument();
	});

	test('about the share shows by the share', async () => {
		const screen = await show();
		await choose('Invested');
		await field('Portfolio').selectOptions('Growth');
		await button('Add this goal').click();
		await refuse(
			screen,
			0,
			'Portfolio allocation percentages must be greater than 0 and at most 100'
		);
		await expect.element(field('Portfolio share (%)')).toHaveFocus();
	});

	test('a number the browser cannot read is not sent as nothing', async () => {
		await show();
		await field('Name').fill('Boat');
		for (const name of ['Interest, a year', 'Price']) await mistype(name);
		await button('Add this goal').click();
		expect(sent).toHaveLength(0);
		expect(alert().elements().map(words)).toEqual([unread, unread]);
		expect(described('Price')).toContain(unread);
		expect(described('Interest, a year')).toContain(unread);
		await expect.element(field('Price')).toHaveFocus();
		await field('Price').fill('900');
		expect(alert().elements().map(words), 'the other field is still wrong').toEqual([unread]);
		await expect.element(field('Price')).not.toHaveAttribute('aria-invalid');
		await field('Interest, a year').fill('1');
		await expect.element(alert()).not.toBeInTheDocument();
		await field('Interest, a year').fill('');
		await button('Add this goal').click();
		expect(sent.map((one) => one.fields)).toMatchObject([{ targetAmount: '900', interest: '' }]);
	});

	test('an unreadable number is forgotten with its field', async () => {
		await show();
		await choose('Invested');
		await mistype('Monthly contribution');
		await mistype('Price');
		await button('Add this goal').click();
		expect(described('Monthly contribution')).toContain(unread);
		await choose('Savings');
		await choose('Invested');
		expect(described('Monthly contribution')).toBe('EUR');
		expect(described('Price'), 'this one was there all the time').toContain(unread);
	});

	test('about a field that is not there shows beside the button', async () => {
		const screen = await show({ portfolios: [] });
		await choose('Invested');
		await button('Add this goal').click();
		await refuse(screen, 0, 'Choose a portfolio.');
		expect(alert().elements().map(words)).toEqual(['Choose a portfolio.']);
	});

	test('about the whole goal shows beside the button', async () => {
		const screen = await show();
		await field('Name').fill('Boat');
		await button('Add this goal').click();
		await refuse(screen, 0, 'Could not save the goal. Try again.');
		expect(alert().elements().map(words)).toEqual(['Could not save the goal. Try again.']);
		expect(alert().element().closest('form')).toBe(field('Name').element().closest('form'));
		await expect.element(field('Name')).toHaveValue('Boat');
		await expect.element(button('Add this goal')).toHaveFocus();
		await expect.element(link('See your goals in a new tab')).not.toBeInTheDocument();
	});

	test('stays with what was typed when the page loads again without a plan', async () => {
		const screen = await show();
		await field('Price').fill('900');
		await button('Add this goal').click();
		await refuse(screen, 0, 'Could not save the goal. Try again.');
		await screen.rerender({ data: { ...base, currency: null, portfolios: null } } as never);
		await expect.element(alert()).toHaveTextContent('Could not save the goal. Try again.');
		await expect.element(field('Price')).toHaveValue(900);
		await expect.element(field('Currency')).toHaveValue('EUR');
	});

	test('from before the page was ready shows at the top', async () => {
		await show({}, { problem: 'Enter what it will cost.' });
		await expect.element(alert()).toHaveTextContent('Enter what it will cost.');
	});
});

describe('when the plan loads again', () => {
	const asks = (code: string) => `What you typed is not converted. Is it in ${code}?`;
	const now = (change: object) => ({ data: { ...base, ...change } }) as never;

	test('a price that was not touched follows it, a typed one stays', async () => {
		const screen = await show({ kind: 'emergency' });
		await screen.rerender(now({ kind: 'emergency', emergencyPrice: 6000 }));
		await expect.element(field('Price')).toHaveValue(6000);
		expect(described('Price')).toBe('EUR Three months of what you spend.');
		await screen.rerender(now({ kind: 'emergency', emergencyPrice: null }));
		await expect.element(field('Price')).toHaveValue(6000);
		await field('Price').fill('7000');
		await screen.rerender(now({ kind: 'emergency', emergencyPrice: 9000 }));
		await expect.element(field('Price')).toHaveValue(7000);
	});

	test('in another currency, that is the one of a form without amounts', async () => {
		const screen = await show({ kind: 'emergency' });
		await screen.rerender(now({ kind: 'emergency', currency: 'USD', emergencyPrice: 9000 }));
		await expect.element(field('Currency')).toHaveValue('USD');
		await expect.element(field('Price')).toHaveValue(9000);
		expect(screen.text()).not.toContain('not converted');
		await button('Add this goal').click();
		expect(sent[0].fields).toMatchObject({ baseCurrency: 'USD', targetAmount: '9000' });
	});

	test.each([
		['goal', 'Price'],
		['goal', 'Saved so far'],
		['debt', 'Smallest payment allowed']
	])(
		'in another currency, amounts are asked about before they are sent: %s, %s',
		async (kind, name) => {
			const screen = await show({ kind });
			await field(name).fill('60');
			await screen.rerender(now({ kind, currency: 'USD' }));
			await expect.element(field('Currency')).toHaveValue('USD');
			expect(screen.text()).toContain(asks('USD'));
			await expect.element(button(/^Add this/)).not.toBeInTheDocument();
			await button('Yes, it is in USD').click();
			expect(sent).toHaveLength(0);
			expect(screen.text()).not.toContain('not converted');
			await expect.element(field(name)).toHaveValue(60);
			await button(/^Add this/).click();
			expect(sent[0].fields).toMatchObject({ baseCurrency: 'USD' });
		}
	);

	test('an amount that was typed and emptied is no question', async () => {
		const screen = await show();
		await field('Price').fill('900');
		await field('Price').fill('');
		await screen.rerender(now({ currency: 'USD' }));
		await expect.element(field('Currency')).toHaveValue('USD');
		expect(screen.text()).not.toContain('not converted');
		await expect.element(button('Add this goal')).toBeVisible();
	});

	test('an amount that is not asked for any more is no question, until it is back', async () => {
		const screen = await show();
		await choose('Invested');
		await field('Monthly contribution').fill('50');
		await choose('Savings');
		await screen.rerender(now({ currency: 'USD' }));
		await expect.element(field('Currency')).toHaveValue('USD');
		expect(screen.text()).not.toContain('not converted');
		await expect.element(button('Add this goal')).toBeVisible();
		await choose('Invested');
		expect(screen.text()).toContain(asks('USD'));
	});

	test('the answer is about the amounts that are there', async () => {
		const screen = await show();
		await field('Price').fill('900');
		await choose('Invested');
		await field('Monthly contribution').fill('50');
		await choose('Savings');
		await screen.rerender(now({ currency: 'USD' }));
		await button('Yes, it is in USD').click();
		expect(screen.text()).not.toContain('not converted');
		await choose('Invested');
		expect(screen.text()).toContain(asks('USD'));
	});

	test('its currency stays in the list when the plan does not load', async () => {
		const others = base.currencies;
		const cfa = { value: 'XAF', label: 'Central African CFA Franc (XAF)' };
		const screen = await show({ currency: 'XAF', currencies: [cfa, ...others] });
		await screen.rerender(now({ currency: null, currencies: others }));
		await expect.element(field('Currency')).toHaveValue('XAF');
		await expect.element(field('Currency')).toHaveDisplayValue(cfa.label);
	});

	test('a currency that is chosen answers for the amounts, and stays', async () => {
		const screen = await show();
		await field('Price').fill('900');
		await screen.rerender(now({ currency: 'USD' }));
		await field('Currency').selectOptions('EUR');
		expect(screen.text()).not.toContain('not converted');
		await screen.rerender(now({ currency: 'USD', today: '2027-01-01' }));
		await expect.element(field('Currency')).toHaveValue('EUR');
		await expect.element(button('Add this goal')).toBeVisible();
	});
});

describe('a lost answer', () => {
	const lost = 'Could not check that the goal is saved. Look at your goals before you try again.';

	test.each([
		['from the API', { type: 'failure', data: { problem: lost } }],
		['from the server', { type: 'error', error: new Error('offline') }]
	])('%s says to look first, and keeps what was typed', async (_name, result) => {
		const screen = await show();
		await field('Name').fill('Boat');
		await button('Add this goal').click();
		await sent[0].answer(result);
		await expect.element(page.getByRole('alert')).toHaveTextContent(lost);
		const goals = link('See your goals in a new tab');
		await expect.element(goals).toHaveAttribute('href', '/goals');
		await expect.element(goals).toHaveAttribute('target', '_blank');
		await expect.element(field('Name')).toHaveValue('Boat');
		// It is still true of another choice, and of a number that cannot be read.
		await page.getByText('Invested', { exact: true }).click();
		await expect.element(page.getByRole('alert')).toHaveTextContent(lost);
		await page.getByText('Savings', { exact: true }).click();
		await field('Price').click();
		await userEvent.keyboard('-');
		await button('Add this goal').click();
		await expect.element(field('Price')).toHaveAttribute('aria-invalid', 'true');
		expect(screen.text()).toContain(lost);
		expect(sent).toHaveLength(1);
	});
});

describe('the free limit', () => {
	const note = (limit: number) =>
		`Free includes ${limit} active goals. This one is saved as parked.`;

	test.each([2, 5])('of %s is said before, and the goal is sent as parked', async (limit) => {
		const { text } = await show({ parkedLimit: limit });
		expect(text()).toContain(note(limit));
		await button('Add this goal').click();
		expect(sent[0].fields).toMatchObject({ status: 'paused' });
	});

	test('found out by the server: the goal can be saved as parked', async () => {
		const screen = await show();
		await field('Name').fill('Boat');
		await expect.element(button('Save it as parked')).not.toBeInTheDocument();
		await button('Add this goal').click();
		await refuse(
			screen,
			0,
			'Free has no room for another active goal. You can save this one as parked.'
		);
		await field('Name').click();
		await userEvent.keyboard('{Enter}');
		expect(sent[1].fields, 'Enter parks nothing').toMatchObject({ name: 'Boat', status: 'active' });
		await refuse(
			screen,
			1,
			'Free has no room for another active goal. You can save this one as parked.'
		);
		await button('Add this goal').click();
		await refuse(screen, 2, 'Free includes 5 active goals. You can save this one as parked.');
		await button('Save it as parked').click();
		expect(sent).toHaveLength(4);
		expect(sent[3].fields).toMatchObject({ name: 'Boat', status: 'paused' });
		await refuse(screen, 3, 'Could not save the goal. Try again.');
		await expect.element(page.getByRole('alert')).toHaveFocus();
	});

	test('the offer to park stays while a number cannot be read', async () => {
		const screen = await show();
		await field('Name').fill('Boat');
		await button('Add this goal').click();
		const problem = 'Free has no room for another active goal. You can save this one as parked.';
		await refuse(screen, 0, problem);
		await mistype('Price');
		await button('Save it as parked').click();
		expect(sent).toHaveLength(1);
		await expect.element(field('Price')).toHaveFocus();
		expect(screen.text()).toContain(problem);
		await field('Price').fill('900');
		await button('Save it as parked').click();
		expect(sent[1].fields).toMatchObject({ targetAmount: '900', status: 'paused' });
	});
});

/** Every text of the page, in each state it can be in. */
async function everyText(locale: string, kind: string) {
	app.page.data.locale = locale;
	sent.length = 0;
	const found = new Set<string>();
	const look = (container: Element) => {
		const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const text = (walker.currentNode.nodeValue ?? '').replace(/\s+/g, ' ').trim();
			if (/\p{L}/u.test(text)) found.add(text);
		}
	};
	for (const portfolios of [base.portfolios, [], null]) {
		const screen = await show({ kind, portfolios, parkedLimit: portfolios ? 2 : null });
		look(screen.container);
		const invest = screen.container.querySelector<HTMLElement>('input[value=invest]');
		invest?.click();
		await tick();
		look(screen.container);
		for (const problem of [
			'Target date must be in the future',
			'Could not check that the goal is saved. Look at your goals before you try again.',
			'Free has no room for another active goal. You can save this one as parked.'
		]) {
			(button(/^Add this|^Adicionar est/).element() as HTMLElement).click();
			await refuse(screen, sent.length - 1, problem);
			look(screen.container);
		}
		await screen.unmount();
	}
	for (const same of ['EUR', 'Euro (EUR)', 'US Dollar (USD)', 'Growth', 'Income'])
		found.delete(same);
	return found;
}

describe('Portuguese', () => {
	const kinds = ['goal', 'emergency', 'debt'];
	test.each(kinds)('leaves no English: %s', async (kind) => {
		const before = await everyText('en', kind);
		const after = await everyText('pt-PT', kind);
		expect(before.size).toBeGreaterThan(14);
		expect([...after].filter((text) => before.has(text))).toEqual([]);
	});

	test('the name of an emergency fund', async () => {
		app.page.data.locale = 'pt-PT';
		await show({ kind: 'emergency' });
		await expect.element(field('Nome')).toHaveValue('Fundo de emergência');
	});
});

describe.each(['en', 'pt-PT'])('on a phone, %s', (locale) => {
	test.each(['goal', 'debt'])('%s fits, and is large enough to touch', async (kind) => {
		app.page.data.locale = locale;
		await page.viewport(390, 900);
		const portfolios = [{ id: GROWTH, name: 'A portfolio with a very long name '.repeat(4) }];
		const screen = await show({ kind, portfolios, parkedLimit: 2 });
		const check = () => {
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
			const targets = screen.container.querySelectorAll(
				'form button, a, form label:has(input), form input:not([type=radio], [type=hidden]), form select'
			);
			expect(targets.length).toBeGreaterThan(6);
			for (const target of targets) {
				const { width, height } = target.getBoundingClientRect();
				expect(Math.min(width, height), words(target)).toBeGreaterThanOrEqual(44);
			}
		};
		check();
		screen.container.querySelector<HTMLElement>('input[value=invest]')?.click();
		await tick();
		check();
		(button(/^Add this|^Adicionar est/).element() as HTMLElement).click();
		await refuse(
			screen,
			0,
			'Could not check that the goal is saved. Look at your goals before you try again.'
		);
		check();
	});
});
