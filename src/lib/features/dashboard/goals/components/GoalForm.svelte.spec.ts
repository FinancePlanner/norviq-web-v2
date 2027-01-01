// A goal that exists already. The page of a new goal has its own tests.
import { tick } from 'svelte';
import { beforeEach, expect, describe, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { GoalPlan } from '../types.js';
import GoalForm from './GoalForm.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
interface Sent {
	fields: Record<string, FormDataEntryValue>;
	answer: (result: object) => Promise<void>;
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
				fields: Object.fromEntries(formData),
				answer: async (result: unknown) =>
					((await after) as (options: unknown) => Promise<void>)({ result, update: async () => {} })
			});
		});
	}
}));
const sent = forms.sent as Sent[];

const [GROWTH, INCOME, OLD] = ['4', '5', '6'].map(
	(n) => `${n.repeat(8)}-4444-4444-8444-444444444444`
);
const savings: GoalPlan = {
	id: '11111111-1111-4111-8111-111111111111',
	name: 'Summer in Japan',
	portfolioListId: GROWTH,
	goalType: 'custom',
	targetAmount: 5000.5,
	targetDate: '2027-12-01',
	baseCurrency: 'USD',
	startingCapital: 250,
	monthlyContribution: 0,
	annualContributionGrowth: 0,
	inflationAssumption: 0,
	riskProfile: 'moderate',
	expectedAnnualReturn: 0.025,
	status: 'active',
	kind: 'savings',
	portfolioAllocations: [],
	expenseCategoryLinks: [],
	createdAt: '',
	updatedAt: ''
};
const debt: GoalPlan = {
	...savings,
	name: 'Credit card',
	kind: 'debt',
	targetAmount: 2400,
	startingCapital: 0,
	expectedAnnualReturn: 0,
	debtAnnualRate: 0.145,
	debtMinimumPayment: 60,
	debtBalance: 2180.1234
};
const share = (portfolioListId: string, allocationPercentage: number) => ({
	id: portfolioListId,
	portfolioListId: portfolioListId.toUpperCase(),
	allocationPercentage
});
/** From before the kinds: it has none. */
const invested: GoalPlan = {
	...savings,
	kind: undefined,
	riskProfile: 'aggressive',
	expectedAnnualReturn: 0.08,
	monthlyContribution: 150,
	portfolioAllocations: [share(GROWTH, 40)]
};

const onsaved = vi.fn<(answer: object) => void>();
async function show(goal: GoalPlan, change: object = {}) {
	const screen = await render(GoalForm, {
		goal,
		currency: 'EUR',
		currencies: ['EUR', 'USD'].map((value) => ({ value, label: value })),
		portfolios: [
			{ id: GROWTH, name: 'Growth' },
			{ id: INCOME, name: 'Income' }
		],
		today: '2026-12-31',
		action: '?/save',
		submitLabel: 'Save changes',
		onanswer: () => {},
		onsaved,
		...change
	});
	return {
		...screen,
		text: () => (screen.container.textContent ?? '').replace(/\s+/g, ' ').trim()
	};
}
const field = (name: string) => page.getByLabelText(name, { exact: true });
/** What a screen reader says after the name of a field. */
const described = (name: string) =>
	(field(name).element().getAttribute('aria-describedby') ?? '')
		.split(' ')
		.filter(Boolean)
		.map((id) => (document.getElementById(id)!.textContent ?? '').replace(/\s+/g, ' ').trim())
		.join(' ');
const choose = (name: string) => page.getByText(name, { exact: true }).click();
const save = async () => {
	await page.getByRole('button', { name: 'Save changes' }).click();
	return sent.at(-1)!.fields;
};

beforeEach(() => {
	sent.length = 0;
	onsaved.mockReset();
});

test('savings come back as they are, in their own currency', async () => {
	const { text } = await show(savings);
	expect(await save()).toEqual({
		kind: 'savings',
		startedAs: 'savings',
		startedIn: 'USD',
		name: 'Summer in Japan',
		targetAmount: '5000.5',
		startingCapital: '250',
		baseCurrency: 'USD',
		targetDate: '2027-12-01',
		interest: '2.5'
	});
	expect(text()).not.toContain('Not sure?');
});

test('a long name stays as it is, and a new one has its limit', async () => {
	const name = 'Boat'.repeat(30);
	await show({ ...savings, name });
	await expect.element(field('Name')).toHaveAttribute('maxlength', '80');
	expect(await save()).toMatchObject({ name });
});

test('the amount of savings is what they started with, before the logged money', async () => {
	const { text } = await show(savings);
	await expect.element(field('Saved at the start')).toHaveValue(250);
	expect(described('Saved at the start')).toBe('USD Money you logged comes on top of this.');
	expect(text()).not.toContain('Saved so far');
	await choose('Invested');
	expect(text()).not.toContain('Money you logged');
});

test.each(['2026-12-31', '2026-02-01'])(
	'a date that has passed (%s) is said by its field',
	async (targetDate) => {
		await show({ ...savings, targetDate });
		const id = field('By').element().getAttribute('aria-describedby')!;
		expect(document.getElementById(id)).toHaveTextContent(
			"This goal's date has passed. Choose a new date first."
		);
		await field('By').fill('2027-01-01');
		expect(described('By')).toBe('');
		await field('By').fill('2026-12-31');
		expect(described('By')).toContain('has passed');
	}
);

test('a debt has no kind, and its balance is sent only when it was changed', async () => {
	const { text } = await show(debt);
	await expect.element(page.getByRole('radio')).not.toBeInTheDocument();
	await expect.element(field('Balance')).toHaveValue(2180.12);
	expect(text()).toContain('An estimate since the last balance you gave.');
	expect(text()).not.toContain('Already paid this month?');
	const unchanged = {
		kind: 'debt',
		startedAs: 'debt',
		startedIn: 'USD',
		name: 'Credit card',
		baseCurrency: 'USD',
		targetDate: '2027-12-01',
		interest: '14.5',
		debtMinimumPayment: '60'
	};
	expect(await save()).toEqual(unchanged);
	await sent[0].answer({ type: 'failure', data: { problem: 'No' } });

	await field('Balance').fill('2100');
	expect(await save()).toEqual({ ...unchanged, debtBalance: '2100' });
	await sent[1].answer({ type: 'success', data: { done: 'x' } });
	expect(onsaved.mock.calls).toEqual([[{ done: 'x' }]]);
	// Sent again later, it would count as another correction.
	expect(await save()).toEqual(unchanged);
});

describe('a balance, when the goal loads again', () => {
	const now = (debtBalance: number) => ({ goal: { ...debt, debtBalance } });

	test('that was not touched is the new one', async () => {
		const { rerender } = await show(debt);
		await rerender(now(2190));
		await expect.element(field('Balance')).toHaveValue(2190);
		expect(await save()).not.toHaveProperty('debtBalance');
	});

	test('that was typed stays, and is sent', async () => {
		const { rerender } = await show(debt);
		await field('Balance').fill('2100');
		await rerender(now(2190));
		await expect.element(field('Balance')).toHaveValue(2100);
		expect(await save()).toMatchObject({ debtBalance: '2100' });
	});

	test('that was saved without an answer is not sent again', async () => {
		const { rerender } = await show(debt);
		await field('Balance').fill('2100');
		expect(await save()).toMatchObject({ debtBalance: '2100' });
		await rerender(now(2100));
		await sent[0].answer({ type: 'failure', data: { problem: 'Lost' } });
		// Money was logged after that.
		await rerender(now(2050));
		await expect.element(field('Balance')).toHaveValue(2050);
		expect(await save()).not.toHaveProperty('debtBalance');
	});
});

test('an open month is closed before the balance is corrected', async () => {
	const { text } = await show(debt, { closeFirst: '2026-12' });
	expect(text()).toContain(
		'Already paid this month? Close December first, then correct the balance.'
	);
	expect(described('Balance')).toBe(
		'USD An estimate since the last balance you gave. Already paid this month? Close December first, then correct the balance.'
	);
	await expect
		.element(page.getByRole('link', { name: 'Close December' }))
		.toHaveAttribute('href', '/goals');
});

test('an invested goal shows its portfolio and what it sends', async () => {
	await show(invested);
	await expect.element(page.getByRole('radio', { name: 'Invested' })).toBeChecked();
	await expect.element(field('Portfolio')).toHaveDisplayValue('Growth');
	expect(await save()).toEqual({
		kind: 'invest',
		startedAs: 'invest',
		startedIn: 'USD',
		name: 'Summer in Japan',
		targetAmount: '5000.5',
		startingCapital: '250',
		baseCurrency: 'USD',
		targetDate: '2027-12-01',
		portfolioId: GROWTH,
		allocationPercentage: '40',
		riskProfile: 'aggressive',
		monthlyContribution: '150'
	});
});

test('moved to savings it asks what is saved today, and starts without a rate', async () => {
	const { text } = await show(invested);
	await choose('Savings');
	await expect.element(field('How much is saved today?')).toHaveValue(null);
	expect(text()).not.toMatch(/Money you logged|Saved at the start|Saved so far/);
	await expect.element(field('Interest, a year')).toHaveValue(0);
	expect(await save()).toMatchObject({ kind: 'savings', startingCapital: '', interest: '0' });
	await sent[0].answer({ type: 'failure', data: { problem: 'Enter an amount, or 0.' } });
	await expect.element(field('How much is saved today?')).toHaveFocus();
	await field('How much is saved today?').fill('900');
	expect(await save()).toMatchObject({ startingCapital: '900' });
});

test('savings moved to invested need a portfolio', async () => {
	await show(savings);
	await choose('Invested');
	expect(await save()).toMatchObject({ kind: 'invest', portfolioId: '', monthlyContribution: '0' });
	await sent[0].answer({ type: 'failure', data: { problem: 'Choose a portfolio.' } });
	await expect.element(field('Portfolio')).toHaveFocus();
});

test.each([[[]], [null]])(
	'an invested goal without rows starts from all of its portfolio: %o',
	async (portfolioAllocations) => {
		await show({ ...invested, portfolioAllocations });
		await expect.element(field('Portfolio')).toHaveDisplayValue('Growth');
		await expect.element(field('Portfolio share (%)')).toHaveValue(100);
		expect(await save()).toMatchObject({ portfolioId: GROWTH, allocationPercentage: '100' });
	}
);

test('several portfolios are shown and kept, unless another one is picked', async () => {
	const { text } = await show({
		...invested,
		portfolioAllocations: [share(GROWTH, 60), share(OLD, 25.5)]
	});
	expect(text()).toContain('Growth, 60%');
	expect(text()).toContain('A portfolio not in your list, 25.5%');
	await expect.element(field('Portfolio')).toHaveDisplayValue('Keep these portfolios');
	await expect.element(field('Portfolio share (%)')).not.toBeInTheDocument();
	const kept = await save();
	expect(kept).toMatchObject({ kind: 'invest', portfolioId: '' });
	expect(kept).not.toHaveProperty('allocationPercentage');
	const about = 'Portfolio allocation percentages must be greater than 0 and at most 100';
	await sent[0].answer({ type: 'failure', data: { problem: about } });
	await expect.element(page.getByRole('alert')).toHaveTextContent(about);
	await field('Portfolio').selectOptions('Income');
	expect(await save()).toMatchObject({ portfolioId: INCOME, allocationPercentage: '100' });
});

test('an unreadable share is forgotten when the portfolios are kept after all', async () => {
	await show({ ...invested, portfolioAllocations: [share(GROWTH, 60), share(OLD, 25.5)] });
	await field('Portfolio').selectOptions('Income');
	await field('Portfolio share (%)').clear();
	await field('Portfolio share (%)').click();
	// Not at once: Svelte clears a number field that gets two keys in one tick.
	for (const key of '2e') {
		await userEvent.keyboard(key);
		await tick();
	}
	await page.getByRole('button', { name: 'Save changes' }).click();
	expect(sent).toHaveLength(0);
	expect(described('Portfolio share (%)')).toContain('Could not read this number.');
	await field('Portfolio').selectOptions('Keep these portfolios');
	await field('Portfolio').selectOptions('Income');
	expect(described('Portfolio share (%)')).toBe('');
});

test('a portfolio stays when the list did not load', async () => {
	const { text } = await show(invested, { portfolios: null });
	expect(text()).toContain('Your portfolios could not be loaded.');
	expect(text()).toContain('Portfolio, 40%');
	expect(text()).not.toContain('not in your list');
	expect(await save()).toMatchObject({
		kind: 'invest',
		portfolioId: '',
		riskProfile: 'aggressive'
	});
});
