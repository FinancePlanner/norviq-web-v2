import { tick } from 'svelte';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import debts from '#lib/features/dashboard/goals/__fixtures__/debt.json';
import numbers from '#lib/features/dashboard/goals/__fixtures__/numbers.json';
import leftOut from '#lib/features/dashboard/goals/__fixtures__/left-out.json';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);
const navigation = vi.hoisted(() => ({
	after: [] as ((n: unknown) => void)[],
	retry: vi.fn<() => Promise<void>>(async () => {})
}));
vi.mock('$app/navigation', () => ({
	invalidateAll: navigation.retry,
	afterNavigate: (callback: (n: unknown) => void) => navigation.after.push(callback)
}));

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

const PORTFOLIO = '44444444-4444-4444-8444-444444444444';
const savings = {
	id: short.goals[0].id,
	name: 'Summer in Japan',
	portfolioListId: PORTFOLIO,
	goalType: 'custom',
	targetAmount: 5000,
	targetDate: '2027-12-01',
	baseCurrency: 'EUR',
	startingCapital: 0,
	monthlyContribution: 0,
	annualContributionGrowth: 0,
	inflationAssumption: 0,
	riskProfile: 'moderate',
	expectedAnnualReturn: 0.02,
	status: 'active',
	kind: 'savings',
	portfolioAllocations: [],
	expenseCategoryLinks: [],
	createdAt: '2026-01-01T00:00:00Z',
	updatedAt: '2026-01-02T00:00:00Z'
};
const invested = {
	...savings,
	kind: 'invest',
	monthlyContribution: 150,
	expectedAnnualReturn: 0.06,
	portfolioAllocations: [{ id: 'a', portfolioListId: PORTFOLIO, allocationPercentage: 60 }]
};
const debt = {
	...savings,
	id: debts.goals[1].id,
	name: 'Credit card',
	kind: 'debt',
	targetAmount: 3000,
	debtAnnualRate: 0.18,
	debtMinimumPayment: 60,
	debtBalance: 2400
};
const points = [
	{ date: '2026-12-31', plannedValue: 100, actualValue: 90, projectedValue: 90 },
	{ date: '2027-06-30', plannedValue: 2500, actualValue: null, projectedValue: 2000 },
	{ date: '2027-12-01', plannedValue: 5000, actualValue: null, projectedValue: 4000 }
];
const progress = {
	goalId: savings.id,
	currency: 'EUR',
	currentValue: 90,
	targetAmount: 5000,
	percentComplete: 0.24,
	plannedValueToday: 100,
	projectedValueAtTarget: 4000,
	projectedCompletionDate: null,
	driftAmount: -10,
	driftMonths: 2,
	driftState: 'behind',
	plannedMonthlyContribution: 150,
	observedMonthlyContribution: 120,
	trajectory: points,
	warnings: [],
	calculatedAt: '2026-12-31T00:00:00Z'
};
const suggestion = {
	id: '66666666-6666-4666-8666-666666666666',
	goalId: savings.id,
	kind: 'contribution',
	title: 'Increase monthly contributions',
	explanation: 'Adding EUR 50 per month gets you there by your date.',
	status: 'open',
	createdAt: '2026-12-31T00:00:00Z'
};
/** The other ones that the server writes. */
const suggestions = [
	suggestion,
	[
		'Redirect flexible spending',
		'Redirecting up to EUR 80 per month from linked categories can fund this goal. Review the budget draft before applying it.'
	],
	[
		'Review allocation within your risk band',
		'A scenario up to one percentage point above the moderate return assumption remains inside the configured guardrail. Review a rebalance draft before applying trades.'
	],
	[
		'Consider a later target date',
		'Extending the target by 3 months preserves the current contribution trajectory.'
	],
	[
		'You have contribution headroom',
		'You could reduce monthly contributions by EUR 20 and remain on plan under current assumptions.'
	],
	[
		'Increase monthly contributions',
		'Adding EUR 50 per month closes the projected shortfall at the current return assumption.'
	]
].map((one, i) =>
	Array.isArray(one) ? { ...suggestion, id: `${i}`, title: one[0], explanation: one[1] } : one
);
const entry = (id: string, occurredAt: string, amount: number, note?: string) => ({
	id,
	goalId: savings.id,
	amount,
	occurredAt,
	note,
	createdAt: '2026-12-31T00:00:00Z'
});
const base = {
	id: savings.id.toLowerCase(),
	goal: savings,
	plan: short,
	portfolios: [{ id: PORTFOLIO, name: 'Growth' }],
	projects: true,
	progress,
	suggestions: [],
	logged: [entry('1', '2026-12-20', 50, 'Bonus 2026')],
	currencies: [
		{ value: 'EUR', label: 'Euro (EUR)' },
		{ value: 'USD', label: 'US Dollar (USD)' }
	],
	today: '2026-12-31',
	notice: ''
};
const aDebt = {
	id: debt.id.toLowerCase(),
	goal: debt,
	plan: debts,
	progress: { ...progress, goalId: debt.id }
};

const words = (element: Element | null) => (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function show(change: object = {}, form: unknown = null) {
	const props = (more: object, answer: unknown) =>
		({ data: { ...base, ...change, ...more }, form: answer }) as never;
	const screen = await render(Page, props({}, form));
	return {
		container: screen.container,
		text: () => words(screen.container),
		/** The page with other data. */
		again: (more: object = {}, answer: unknown = null) => screen.rerender(props(more, answer))
	};
}
const field = (name: string) => page.getByLabelText(name, { exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });
const link = (name: string) => page.getByRole('link', { name, exact: true });
const region = (name: string) => page.getByRole('region', { name, exact: true });
const said = (name: string) => words(region(name).element());
const status = page.getByRole('status');
const success = (data: object) => ({ type: 'success', status: 200, data });
/** The page gets the same object as `form`. */
const refused = (data: object) => ({ type: 'failure', status: 400, data });
const failure = (problem: string) => refused({ problem });

/** An outage: nothing of the goal loads again. */
const nothing = {
	goal: null,
	plan: null,
	portfolios: null,
	projects: false,
	progress: null,
	suggestions: null,
	logged: null
};
const CHANGED = 'This goal changed in the meantime.';
const NOW = `${CHANGED} Here is what it is now.`;
const count = (text: string, part: string) => text.split(part).length - 1;

beforeEach(async () => {
	sent.length = 0;
	navigation.after.length = 0;
	navigation.retry.mockClear();
	app.page.data.locale = 'en';
	document.documentElement.classList.remove('dark');
	await page.viewport(1440, 900);
});

const PLAN = 'What the plan says';
describe('what the plan says', () => {
	test('the name, the way back, and the row of the plan', async () => {
		await show();
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Summer in Japan');
		await expect.element(link('Goals')).toHaveAttribute('href', '/goals');
		expect(said(PLAN)).toContain('€5,000 by Dec 2027');
		expect(said(PLAN)).toContain('€417 a month on its own');
		expect(said(PLAN)).toContain('Oct 2027 2 months early');
	});

	test('the name is not in the title of the page, which analytics reads', async () => {
		await show();
		await vi.waitFor(() => expect(document.title).toBe('Goal - Norviq'));
		app.page.data.locale = 'pt-PT';
		await show();
		await vi.waitFor(() => expect(document.title).toBe('Objetivo - Norviq'));
	});

	test('on a phone the month it is reached starts below the price', async () => {
		await page.viewport(390, 844);
		await show();
		const left = (text: string) =>
			Math.round(
				region(PLAN).getByText(text, { exact: true }).element().getBoundingClientRect().left
			);
		expect(left('Oct 2027')).toBe(left('€5,000 by Dec 2027'));
		expect(left('2 months early')).toBe(left('€5,000 by Dec 2027'));
	});

	test('a late goal', async () => {
		const { id, name } = short.goals[1];
		await show({ id: id.toLowerCase(), goal: { ...savings, id, name } });
		expect(said(PLAN)).toContain('Jan 2031 13 months late');
	});

	test('what a debt costs, and what only the smallest payment costs', async () => {
		await show(aDebt);
		expect(said(PLAN)).toContain('€2,400 to clear by Dec 2027');
		expect(said(PLAN)).toContain('Dec 2027 On time');
		expect(said(PLAN)).toContain('Pay each month €220');
		expect(said(PLAN)).toContain('That is €160 on top of the €60 you already pay. Interest: €240.');
		expect(said(PLAN)).toContain(
			'With only the smallest payment it takes about 5 years and costs about €1,290 in interest.'
		);
	});

	const withDebt = (change: object, monthlyNeed = 160.03) => ({
		...aDebt,
		plan: {
			...debts,
			goals: debts.goals.map((goal) =>
				goal.debt
					? { ...goal, monthlyNeed, debt: { ...goal.debt, newMoney: monthlyNeed, ...change } }
					: goal
			)
		}
	});
	test('a debt that never clears on the smallest payment', async () => {
		await show(
			withDebt({ neverClearsOnMinimum: true, monthsOnMinimum: null, interestOnMinimum: null })
		);
		expect(said(PLAN)).toContain('With only the smallest payment this debt never clears.');
		expect(said(PLAN)).not.toMatch(/it takes|null|NaN/);
	});

	test.each([
		[1, 'about 1 month'],
		[23, 'about 23 months'],
		[24, 'about 2 years'],
		[32, 'about 3 years']
	])('%i months on the smallest payment', async (monthsOnMinimum, duration) => {
		await show(withDebt({ monthsOnMinimum }));
		expect(said(PLAN)).toContain(`it takes ${duration} and`);
	});

	test('a debt without a smallest payment, and one where it is enough', async () => {
		const { again } = await show(withDebt({ minimumPayment: 0 }));
		expect(said(PLAN)).toContain('Pay each month €160');
		expect(said(PLAN)).not.toMatch(/on top|smallest/);
		await again(withDebt({}, 0));
		expect(said(PLAN)).toContain('Pay each month €60');
		expect(said(PLAN)).toContain('The smallest payment is enough. Interest: €240.');
		expect(said(PLAN)).not.toContain('With only');
	});

	test('a date that has passed has no amount for each month', async () => {
		const plan = structuredClone(short);
		Object.assign(plan.goals[0], { datePassed: true, targetMonth: '2026-06' });
		await show({ plan, goal: { ...savings, targetDate: '2026-06-01' } });
		expect(said(PLAN)).toContain('The date has passed');
		expect(said(PLAN)).not.toContain('a month');
		await expect
			.element(field('By'))
			.toHaveAccessibleDescription("This goal's date has passed. Choose a new date first.");
	});

	test('without the numbers it says so, and calls nothing late', async () => {
		const { id } = numbers.goals[0];
		const { text } = await show({
			id: id.toLowerCase(),
			goal: { ...savings, id },
			plan: numbers,
			projects: false,
			suggestions: null
		});
		expect(said(PLAN)).toContain('€417 a month on its own');
		expect(said(PLAN)).toContain(
			'Norviq can tell when you get there once it knows what is really left each month.'
		);
		await expect.element(link('Check your numbers')).toHaveAttribute('href', '/goals');
		expect(text()).not.toMatch(/late|behind|never|Not at this pace|Projection/i);
	});

	test('a plan that did not load leaves the form', async () => {
		await show({ plan: null, projects: false, suggestions: null });
		expect(said(PLAN)).toContain('The plan could not be loaded.');
		await expect.element(field('Price')).toHaveValue(5000);
		expect(said(PLAN)).not.toContain('Norviq can tell');
	});

	test('a goal the plan leaves out says why', async () => {
		const [left] = leftOut.leftOut;
		await show({
			id: left.id.toLowerCase(),
			goal: { ...savings, id: left.id },
			plan: leftOut,
			projects: false,
			suggestions: null
		});
		expect(said(PLAN)).toMatch(/Not counted, because/);
	});

	test('a completed goal has its form and cannot be parked', async () => {
		await show({
			goal: { ...savings, status: 'completed' },
			projects: false,
			progress: null,
			suggestions: null,
			logged: null
		});
		expect(said(PLAN)).toContain('This goal is completed, so the plan does not count it.');
		await expect.element(button('Save changes')).toBeVisible();
		for (const name of ['Park', 'Make active', 'Log money'])
			await expect.element(button(name)).not.toBeInTheDocument();
	});
});

describe('parking', () => {
	const parked = {
		goal: { ...savings, status: 'paused' },
		projects: false,
		progress: null,
		suggestions: null,
		logged: null
	};

	test('a parked goal has a form, and no projection', async () => {
		await show(parked);
		expect(said(PLAN)).toContain('Parked goals cost nothing until you make them active.');
		await expect.element(field('Price')).toHaveValue(5000);
		for (const name of ['Projection', 'Log money', 'What-if simulator', 'Adjustment options'])
			await expect.element(region(name)).not.toBeInTheDocument();
		await button('Make active').click();
		expect(sent[0]).toMatchObject({
			action: '?/status',
			fields: { goalId: savings.id, status: 'active' }
		});
	});

	test('says so at the top, with the focus there', async () => {
		const { again } = await show();
		await button('Park').click();
		expect(sent[0].fields).toEqual({ goalId: savings.id, status: 'paused' });
		const data = { done: 'The goal is parked.' };
		await sent[0].answer(success(data), () => again(parked, data));
		await expect.element(page.getByText(data.done)).toBeVisible();
		await expect.element(status).toHaveFocus();
		await expect.element(button('Make active')).toBeVisible();
	});

	test('the limit is said beside the button', async () => {
		await show(parked);
		await button('Make active').click();
		await sent[0].answer(failure('Free includes 5 active goals. Park one, or see Pro.'));
		await expect
			.element(region(PLAN).getByRole('alert'))
			.toHaveTextContent('Free includes 5 active goals. Park one, or see Pro.');
	});
});

describe('parking without an answer', () => {
	const unsure = 'Could not check that the goal changed. It is safe to try again.';
	const data = { problem: unsure, reload: true };
	const lost = { type: 'failure', status: 502, data };

	test('it is parked on the page: pressing again would undo it, so nothing asks for that', async () => {
		const { again, text } = await show();
		await button('Park').click();
		await sent[0].answer(lost, () =>
			again({ goal: { ...savings, status: 'paused' }, projects: false }, data)
		);
		await expect.element(button('Make active')).toBeVisible();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(text()).not.toContain(unsure);
	});

	test('it is not parked: says that it is safe to try again', async () => {
		const { again } = await show();
		await button('Park').click();
		await sent[0].answer(lost, () => again({}, data));
		await expect.element(region(PLAN).getByRole('alert')).toHaveTextContent(unsure);
		await expect.element(button('Park')).toBeVisible();
	});
});

const PLAN_CHANGED = 'Your plan changed.';
const NEW_FIGURES = `${PLAN_CHANGED} Here are the new figures.`;

test('a refusal to park stays when nothing loads again', async () => {
	const { again, text } = await show();
	await button('Park').click();
	const data = { problem: NEW_FIGURES, reload: true };
	await sent[0].answer(refused(data), () => again(nothing, data));
	const alert = region(PLAN).getByRole('alert');
	await expect.element(alert.getByText(PLAN_CHANGED, { exact: true })).toBeVisible();
	expect(text()).not.toContain(NEW_FIGURES);
	await expect.element(button('Try again')).toBeVisible();
	await expect.element(button('Park')).toBeVisible();
	await again({}, data);
	await expect.element(alert).toHaveTextContent(NEW_FIGURES);
});

test('at the top it says that there are new figures only when they are there', async () => {
	const data = { problem: NEW_FIGURES };
	const { again } = await show({ plan: null }, data);
	await expect.element(page.getByText(PLAN_CHANGED, { exact: true })).toBeVisible();
	await again({ plan: short }, data);
	await expect.element(page.getByText(NEW_FIGURES)).toBeVisible();
});

describe('the form', () => {
	const done = { done: 'The goal is saved.' };

	test('shows what was saved, with the focus on the sentence that says so', async () => {
		const { again } = await show();
		await field('Price').fill('6000');
		await button('Save changes').click();
		expect(sent[0]).toMatchObject({ action: '?/save', fields: { targetAmount: '6000' } });
		const goal = { ...savings, targetAmount: 6000.5 };
		await sent[0].answer(success(done), () => again({ goal }, done));
		await expect.element(page.getByText(done.done)).toBeVisible();
		await expect.element(status).toHaveFocus();
		await expect.element(field('Price')).toHaveValue(6000.5);
	});

	test('a debt that was saved is not corrected a second time', async () => {
		const { again } = await show(aDebt);
		await field('Balance').fill('2100');
		await button('Save changes').click();
		expect(sent[0].fields).toMatchObject({ debtBalance: '2100' });
		await sent[0].answer(success(done), () =>
			again({ goal: { ...debt, debtBalance: 2100 } }, done)
		);
		await button('Save changes').click();
		expect(sent[1].fields).not.toHaveProperty('debtBalance');
	});

	test('a refusal is by its field, and what was typed stays', async () => {
		await show();
		await field('Price').fill('0');
		await button('Save changes').click();
		await sent[0].answer(failure('Enter what it will cost.'));
		await expect.element(field('Price')).toHaveFocus();
		await expect.element(field('Price')).toHaveValue(0);
		await expect.element(field('Price')).toHaveAccessibleDescription(/Enter what it will cost\./);
	});

	test('a double press sends it once', async () => {
		await show();
		const press = button('Save changes').element() as HTMLButtonElement;
		press.click();
		press.click();
		await tick();
		expect(sent).toHaveLength(1);
	});

	const unsure = 'Could not check that the goal is saved. It is safe to save it again.';
	test('a lost answer keeps what was typed, also when nothing loads again', async () => {
		const { again } = await show();
		await field('Price').fill('6000');
		await button('Save changes').click();
		const data = { problem: unsure, reload: true };
		await sent[0].answer(refused(data), () =>
			again(
				{
					goal: null,
					plan: null,
					projects: false,
					progress: null,
					suggestions: null,
					logged: null
				},
				data
			)
		);
		await expect.element(page.getByText(unsure)).toBeVisible();
		await expect.element(field('Price')).toHaveValue(6000);
		await expect
			.element(page.getByText('The new figures could not be loaded, so these are from before.'))
			.toBeVisible();
	});

	test('its currency stays in the list when the goal does not load again', async () => {
		const others = ['EUR', 'USD'].map((value) => ({ value, label: value }));
		const cfa = { value: 'XAF', label: 'Central African CFA Franc (XAF)' };
		const { again } = await show({
			goal: { ...savings, baseCurrency: 'XAF' },
			currencies: [others[0], cfa, others[1]]
		});
		const offered = () =>
			[...field('Currency').element().querySelectorAll('option')].map((one) => one.label);
		expect(offered()).toEqual(['EUR', cfa.label, 'USD']);
		await button('Save changes').click();
		const data = { problem: unsure, reload: true };
		await sent[0].answer(refused(data), () => again({ ...nothing, currencies: others }, data));
		await expect.element(field('Currency')).toHaveValue('XAF');
		expect(offered()).toEqual([cfa.label, 'EUR', 'USD']);
		await button('Save changes').click();
		expect(sent[1].fields).toMatchObject({ baseCurrency: 'XAF', startedIn: 'XAF' });
		// Also after another one was tried.
		await field('Currency').selectOptions('USD');
		expect(offered()).toEqual([cfa.label, 'EUR', 'USD']);
	});

	test('a goal that became another kind starts a new form, and says so at the top', async () => {
		const { again } = await show();
		await field('Price').fill('6000');
		await button('Save changes').click();
		expect(sent[0].fields).toMatchObject({ startedAs: 'savings', startedIn: 'EUR' });
		const data = {
			problem: 'This goal changed in the meantime. Here is what it is now.',
			reload: true
		};
		await sent[0].answer(refused(data), () => again({ goal: invested }, data));
		await expect.element(page.getByRole('alert')).toHaveTextContent(data.problem);
		await expect.element(page.getByRole('radio', { name: 'Invested' })).toBeChecked();
		await expect.element(field('Price')).toHaveValue(5000);
		expect(document.activeElement?.textContent).toContain(data.problem);
	});

	test('without the goal it does not say what it is now, until it loads', async () => {
		const { again, text } = await show();
		await field('Price').fill('6000');
		await button('Save changes').click();
		const data = { problem: NOW, reload: true };
		await sent[0].answer(refused(data), () => again(nothing, data));
		await expect.element(page.getByText(CHANGED, { exact: true })).toBeVisible();
		await vi.waitFor(() => expect(count(text(), CHANGED)).toBe(1));
		expect(text()).not.toContain(NOW);
		await expect.element(button('Try again')).toBeVisible();
		await expect.element(field('Price')).toHaveValue(6000);

		await again({ goal: invested }, data);
		await expect.element(page.getByRole('radio', { name: 'Invested' })).toBeChecked();
		await expect.element(field('Price')).toHaveValue(5000);
		expect(count(text(), NOW)).toBe(1);
		await button('Save changes').click();
		expect(sent[1].fields).toMatchObject({ startedAs: 'invest' });
	});

	test('a lost answer about a portfolio stays when the portfolios are gone', async () => {
		const { again } = await show({ goal: invested });
		await field('Portfolio share (%)').fill('70');
		await button('Save changes').click();
		const data = { problem: unsure, reload: true };
		await sent[0].answer(refused(data), () => again({ portfolios: null }, data));
		await expect.element(region('Edit').getByRole('alert')).toHaveTextContent(unsure);
		await again(nothing, data);
		await expect.element(region('Edit').getByRole('alert')).toHaveTextContent(unsure);
	});

	test('no answer at all says the same', async () => {
		await show();
		await button('Save changes').click();
		await sent[0].answer({ type: 'error', error: new Error('offline') });
		await expect.element(page.getByText(unsure)).toBeVisible();
	});

	test('what was done before is not said next to a lost answer', async () => {
		await show({ notice: 'The goal is saved.' });
		await expect.element(page.getByText('The goal is saved.')).toBeVisible();
		await button('Save changes').click();
		await sent[0].answer({ type: 'error', error: new Error('offline') });
		await expect.element(page.getByText(unsure)).toBeVisible();
		await expect.element(status).toHaveTextContent('');
	});

	test('a started month is closed before a balance is corrected', async () => {
		const today = debts.openMonth;
		await show({ ...aDebt, plan: { ...debts, calculatedAt: `${today}-03T10:00:00Z` } });
		await expect.element(link('Close January')).toHaveAttribute('href', '/goals');
	});
});

describe('logging money', () => {
	const LOG = 'Log money';

	test('sends the amount, the day and the note, and starts again', async () => {
		const { again } = await show();
		await expect.element(field('Date')).toHaveValue('2026-12-31');
		await field('Amount').fill('50.25');
		await field('Note (optional)').fill('Bonus');
		await button(LOG).click();
		expect(sent[0]).toMatchObject({
			action: '?/log',
			fields: { currency: 'EUR', amount: '50.25', occurredAt: '2026-12-31', note: 'Bonus' }
		});
		const data = { done: 'The money is logged.' };
		await sent[0].answer(success(data), () =>
			again({ logged: [entry('2', '2026-12-31', 50.25, 'Bonus'), ...base.logged] }, data)
		);
		await expect.element(status).toHaveFocus();
		await expect.element(page.getByText(data.done)).toBeVisible();
		await expect.element(field('Amount')).toHaveValue(null);
		await expect.element(field('Note (optional)')).toHaveValue('');
		expect(said(LOG)).toContain('31 Dec 2026, Bonus €50.25');
	});

	test('to a debt is only what is above the smallest payment', async () => {
		const { again } = await show(aDebt);
		const hint = 'Only what you pay above the smallest payment.';
		await expect.element(field('Amount')).toHaveAccessibleDescription(`EUR ${hint}`);
		await again({ id: base.id, goal: savings, plan: short });
		await expect.element(field('Amount')).toHaveAccessibleDescription('EUR');
	});

	describe('while last month is open', () => {
		const january = { ...short, openMonth: '2026-12', calculatedAt: '2027-01-03T10:00:00Z' };
		const first =
			'December is still open. Close it on your goals page first, so nothing counts twice.';

		test('it is closed first', async () => {
			await show({ plan: january });
			await expect.element(field('Amount')).toHaveAccessibleDescription(`EUR ${first}`);
			await expect
				.element(region(LOG).getByRole('link', { name: 'Close December', exact: true }))
				.toHaveAttribute('href', '/goals');
		});

		test('in Portuguese, for a debt too', async () => {
			app.page.data.locale = 'pt-PT';
			const plan = { ...debts, openMonth: '2026-12', calculatedAt: '2027-01-03T10:00:00Z' };
			const { text } = await show({ ...aDebt, plan });
			expect(text()).toContain(
				'O mês de dezembro ainda está aberto. Feche-o primeiro na página dos objetivos, para que nada conte duas vezes.'
			);
		});

		test.each<[string, object]>([
			['the open month is this one', { ...january, openMonth: '2027-01' }],
			['this month was closed early', { ...january, openMonth: '2027-02' }],
			['the plan is not set up', { ...january, isSetUp: false }],
			['closing logs nothing to a goal the plan does not count', { ...january, goals: [] }],
			[
				'closing logs nothing to a goal that is done',
				{ ...january, goals: january.goals.map((goal) => ({ ...goal, complete: true })) }
			]
		])('not when %s', async (_, plan) => {
			await show({ plan });
			await expect.element(field('Amount')).toHaveAccessibleDescription('EUR');
			expect(said(LOG)).not.toContain('still open');
		});
	});

	test('a day to come is refused by the date', async () => {
		await show();
		await field('Amount').fill('50');
		await field('Date').fill('2027-01-15');
		await button(LOG).click();
		await sent[0].answer(failure('Contribution must be positive and cannot be in the future'));
		await expect.element(field('Date')).toHaveFocus();
		await expect
			.element(field('Date'))
			.toHaveAccessibleDescription('Contribution must be positive and cannot be in the future');
		await expect.element(field('Amount')).toHaveValue(50);
		await field('Date').fill('2026-12-30');
		await expect.element(field('Date')).not.toHaveAttribute('aria-invalid');
	});

	test('a lost answer warns, keeps what was typed and points at the list', async () => {
		const { again } = await show();
		await field('Amount').fill('50');
		await button(LOG).click();
		const problem =
			'Could not check that the money is logged. Look at the list before you try again.';
		const data = { problem, reload: true };
		await sent[0].answer(refused(data), () => again({ logged: null }, data));
		expect(said(LOG)).toContain(problem);
		await expect.element(field('Amount')).toHaveValue(50);
		expect(said(LOG)).toContain('Bonus 2026');
		expect(said(LOG)).toContain('This list is from before. It may lack your last change.');
	});

	test('a lost answer stays when nothing loads again', async () => {
		const { again } = await show();
		await field('Amount').fill('50');
		await button(LOG).click();
		const problem =
			'Could not check that the money is logged. Look at the list before you try again.';
		const data = { problem, reload: true };
		await sent[0].answer(refused(data), () => again(nothing, data));
		await expect.element(region(LOG).getByRole('alert')).toHaveTextContent(problem);
		await expect.element(field('Amount')).toHaveValue(50);
	});

	describe('to a goal that has another currency now', () => {
		const data = { problem: NOW, reload: true };
		const dollars = { goal: { ...savings, baseCurrency: 'USD', targetAmount: 5400 } };
		const send = async (load: () => Promise<void>) => {
			await field('Amount').fill('50');
			await button(LOG).click();
			await sent[0].answer(refused(data), load);
		};

		test('starts the edit form again', async () => {
			const { again } = await show();
			await send(() => again(dollars, data));
			await expect.element(field('Currency')).toHaveValue('USD');
			await expect.element(field('Price')).toHaveValue(5400);
			await expect.element(region(LOG).getByRole('alert')).toHaveTextContent(NOW);
			await expect.element(field('Amount')).toHaveValue(50);
		});

		test('leaves an edit form alone in which the currency was chosen', async () => {
			const { again } = await show();
			await field('Currency').selectOptions('USD');
			await field('Price').fill('6000');
			await send(() => again({ goal: { ...savings, baseCurrency: 'GBP' } }, data));
			await expect.element(region(LOG).getByRole('alert')).toHaveTextContent(NOW);
			await expect.element(field('Currency')).toHaveValue('USD');
			await expect.element(field('Price')).toHaveValue(6000);
		});

		test('does it when the goal loads later', async () => {
			const { again, text } = await show();
			await send(() => again(nothing, data));
			await expect.element(region(LOG).getByText(CHANGED, { exact: true })).toBeVisible();
			expect(text()).not.toContain(NOW);
			await expect.element(field('Currency')).toHaveValue('EUR');
			await again(dollars, data);
			await expect.element(field('Currency')).toHaveValue('USD');
			await expect.element(region(LOG).getByRole('alert')).toHaveTextContent(NOW);
		});
	});

	test('a list that never loaded is not an empty one', async () => {
		const { again } = await show({ logged: null });
		expect(said(LOG)).toContain('The list could not be loaded.');
		await again({ logged: [] });
		expect(said(LOG)).toContain('Nothing logged yet.');
	});

	test('to an invested goal sets the pace of its projection', async () => {
		await show({ goal: invested });
		await expect
			.element(field('Amount'))
			.toHaveAccessibleDescription(
				'EUR The goal is worth its share of the portfolio. What you log sets the pace of the projection.'
			);
	});

	test('an entry with an old date is first when it was logged last', async () => {
		const logged = [9, 8, 7, 6, 5, 4].map((day) => ({
			...entry(`${day}`, `2026-12-0${day}`, day),
			createdAt: `2026-12-0${day}T09:00:00Z`
		}));
		const late = { ...entry('late', '2026-10-01', 77), createdAt: '2026-12-31T09:00:00Z' };
		await show({ logged: [...logged, late] });
		await expect
			.element(region(LOG).getByRole('listitem').first())
			.toHaveTextContent('1 Oct 2026 €77');
		expect(region(LOG).getByRole('listitem').elements()).toHaveLength(5);
	});

	test('shows the five latest', async () => {
		const logged = [9, 8, 7, 6, 5, 4].map((day) => entry(`${day}`, `2026-12-0${day}`, day));
		await show({ logged });
		await expect.element(region(LOG).getByRole('listitem').nth(4)).toBeVisible();
		expect(region(LOG).getByRole('listitem').elements()).toHaveLength(5);
	});
});

describe('the projection', () => {
	const NAME = 'Projection';

	test('of savings leaves out what a month was planned', async () => {
		const { container } = await show();
		expect(said(NAME)).toContain('24%');
		expect(said(NAME)).toContain('€4,000');
		expect(said(NAME)).not.toMatch(/Planned|Observed/);
		expect(container.querySelectorAll('polyline')).toHaveLength(1);
		await expect.element(region('What-if simulator')).not.toBeInTheDocument();
	});

	test('of invested money has both lines on one scale', async () => {
		const { container } = await show({ goal: invested });
		expect(said(NAME)).toContain('Planned / month €150');
		await expect
			.element(link('Export goal PDF'))
			.toHaveAttribute('href', `/goals/${base.id}/report.pdf`);
		expect(said(NAME)).toContain('Observed / month €120');
		const ends = [...container.querySelectorAll('polyline')].map((line) =>
			Number(line.getAttribute('points')!.split(' ').at(-1)!.split(',')[1])
		);
		expect(ends).toHaveLength(2);
		// The planned line ends at 5,000 and the projected one at 4,000: lower on the page.
		expect(ends[1]).toBeGreaterThan(ends[0]);
	});

	test('the report counts on a monthly amount: only invested money has one', async () => {
		await show();
		await expect.element(region(NAME)).toBeVisible();
		await expect.element(link('Export goal PDF')).not.toBeInTheDocument();
		await show(aDebt);
		await expect.element(link('Export goal PDF')).not.toBeInTheDocument();
	});

	test('the table has the first and the last month of a long course, and not every one', async () => {
		const trajectory = Array.from({ length: 40 }, (_, i) => ({
			...points[1],
			date: `${2027 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`
		}));
		const { container } = await show({
			progress: { ...progress, trajectory }
		});
		const rows = [...container.querySelectorAll('tbody tr')].map(words);
		expect(rows.length).toBeLessThanOrEqual(25);
		expect(rows[0]).toContain('Jan 2027');
		expect(rows.at(-1)).toContain('Apr 2030');
		// The report leaves out months too.
		expect(words(container.querySelector('details p'))).toBe('Selected months.');
	});

	test('says how much of it is saved, or what the investment is worth', async () => {
		const { again } = await show();
		expect(said(NAME)).toContain('Saved so far €90 of €5,000');
		await again({ goal: invested });
		expect(said(NAME)).toContain('Current value €90 of €5,000');
	});

	test('without the numbers of the plan there still is what is saved', async () => {
		const { again } = await show({ projects: false, suggestions: null });
		expect(said('Progress')).toContain('24%');
		expect(said('Progress')).toContain('Saved so far €90 of €5,000');
		expect(said('Progress')).not.toMatch(/by the date|PDF|table/);
		await expect.element(region(NAME)).not.toBeInTheDocument();
		await expect.element(region('Adjustment options')).not.toBeInTheDocument();
		await again({ projects: false, progress: null, suggestions: null });
		expect(said('Progress')).toContain('What is saved could not be loaded.');
	});

	test('of a debt without numbers says what did not load', async () => {
		await show({ ...aDebt, projects: false, progress: null, suggestions: null });
		expect(said('Progress')).toContain('What is paid off could not be loaded.');
	});

	test.each([
		[
			120,
			'It counts on what you put in on average over the last three months, not on what the plan has for it.'
		],
		[0, 'It counts on the monthly contribution of this goal, not on what the plan has for it.']
	])('of invested money says what it counts on: %d', async (observedMonthlyContribution, text) => {
		await show({ goal: invested, progress: { ...progress, observedMonthlyContribution } });
		expect(said(NAME)).toContain(text);
	});

	test('of a debt says what is paid off', async () => {
		await show(aDebt);
		expect(said(NAME)).toContain('Paid off so far €90 of €5,000');
		expect(said(NAME)).toContain('Paid off by the date €4,000');
	});

	test.each([null, []])('without a course there is no chart: %o', async (trajectory) => {
		const { container } = await show({
			progress: { ...progress, trajectory }
		});
		expect(said(NAME)).toContain('24%');
		expect(container.querySelector('polyline')).toBeNull();
		expect(container.querySelector('table')).toBeNull();
	});

	test('that did not load says so, and the rest is there', async () => {
		await show({ progress: null, suggestions: null, goal: invested });
		expect(said(NAME)).toContain('The projection could not be loaded.');
		expect(said('Adjustment options')).toContain('The options could not be loaded.');
		await expect.element(field('Price')).toBeVisible();
		await expect.element(region('What-if simulator')).not.toBeInTheDocument();
	});
});

describe('what-if', () => {
	test('works on invested money, and changes nothing else', async () => {
		await show({ goal: invested });
		const form = region('What-if simulator');
		await form.getByLabelText('Monthly contribution').fill('200');
		await form.getByLabelText('Expected annual return').fill('6.5');
		await button('Run scenario').click();
		expect(sent[0]).toMatchObject({
			action: '?/whatIf',
			fields: { monthlyContribution: '200', expectedAnnualReturn: '6.5' }
		});
		const update = vi.fn<() => Promise<void>>();
		const scenario = { ...progress, projectedValueAtTarget: 5100, driftState: 'ahead' };
		await sent[0].answer(
			success({ whatIf: { baseline: progress, scenario: { ...scenario, driftMonths: -1 } } }),
			update
		);
		await expect.element(form.getByText('€5,100 projected at target, 1 month early')).toBeVisible();
		await expect.element(form.getByText('Baseline: €4,000')).toBeVisible();
		expect(update).not.toHaveBeenCalled();
	});

	test('starts again when the goal has another contribution or return', async () => {
		const { again } = await show({ goal: invested });
		const form = region('What-if simulator');
		await form.getByLabelText('Monthly contribution').fill('999');
		await again({
			goal: { ...invested, monthlyContribution: 175 },
			progress: { ...progress, plannedMonthlyContribution: 175 }
		});
		await expect.element(form.getByLabelText('Monthly contribution')).toHaveValue(175);
		await again({
			goal: { ...invested, monthlyContribution: 175, expectedAnnualReturn: 0.07 },
			progress: { ...progress, plannedMonthlyContribution: 175 }
		});
		await expect.element(form.getByLabelText('Expected annual return')).toHaveValue(7);
	});

	test('says why it did not work', async () => {
		await show({ goal: invested });
		await button('Run scenario').click();
		const problem = 'Choose a return at most one point away from the one of this goal.';
		await sent[0].answer(failure(problem));
		await expect.element(region('What-if simulator').getByRole('alert')).toHaveTextContent(problem);
	});

	test.each([
		['nothing', nothing],
		['no projection', { goal: invested, progress: null }]
	])('a refusal stays when another form loads %s', async (_name, change) => {
		const { again } = await show({ goal: invested });
		const form = region('What-if simulator');
		await form.getByLabelText('Monthly contribution').fill('200');
		await button('Run scenario').click();
		await sent[0].answer(failure('Could not calculate the scenario.'));
		await again(change);
		await expect
			.element(form.getByRole('alert'))
			.toHaveTextContent('Could not calculate the scenario.');
		await expect.element(form.getByLabelText('Monthly contribution')).toHaveValue(200);
	});

	test('a scenario from before is not shown without the new projection', async () => {
		const { again } = await show({ goal: invested });
		await button('Run scenario').click();
		await sent[0].answer(success({ whatIf: { baseline: progress, scenario: progress } }));
		const baseline = page.getByText('Baseline: €4,000');
		await expect.element(baseline).toBeVisible();
		await again({ progress: null });
		await expect.element(baseline).not.toBeInTheDocument();
	});

	test('a scenario goes when the goal has another price, also without a projection', async () => {
		const { again } = await show({ goal: invested });
		await again({ goal: invested, progress: null });
		await button('Run scenario').click();
		await sent[0].answer(success({ whatIf: { baseline: progress, scenario: progress } }));
		const baseline = page.getByText('Baseline: €4,000');
		await expect.element(baseline).toBeVisible();
		await again({ goal: { ...invested }, progress: null });
		await expect.element(baseline).toBeVisible();
		await again({ goal: { ...invested, targetAmount: 9000 }, progress: null });
		await expect.element(baseline).not.toBeInTheDocument();
	});
});

describe('adjustments', () => {
	const OPTIONS = 'Adjustment options';

	test('one can be prepared, and the page says so after it comes back', async () => {
		const { again } = await show({ suggestions: [suggestion] });
		expect(said(OPTIONS)).toContain('Adding EUR 50 per month gets you there by your date.');
		await button('Prepare review draft: Increase monthly contributions').click();
		expect(sent[0]).toMatchObject({
			action: '?/accept',
			fields: { suggestionId: suggestion.id }
		});
		await sent[0].answer({ type: 'redirect', status: 303, location: '/x' });
		const notice = 'Review draft created. No budget or portfolio changes were applied.';
		await again({ notice });
		for (const callback of navigation.after) callback({ type: 'goto' });
		await expect.element(page.getByText(notice)).toBeVisible();
		await expect.element(status).toHaveFocus();
	});

	test('a refusal is beside it', async () => {
		await show({ suggestions: [suggestion] });
		await button('Prepare review draft: Increase monthly contributions').click();
		await sent[0].answer(failure('This adjustment is part of Pro.'));
		await expect
			.element(region(OPTIONS).getByRole('alert'))
			.toHaveTextContent('This adjustment is part of Pro.');
	});

	test('one that is gone leaves the focus on what is said about it', async () => {
		const { again } = await show({ suggestions: [suggestion] });
		await button('Prepare review draft: Increase monthly contributions').click();
		const data = { problem: 'This adjustment is no longer open.', reload: true };
		await sent[0].answer(refused(data), () => again({}, data));
		await expect.element(region(OPTIONS).getByRole('alert')).toHaveFocus();
	});

	test.each([
		['nothing', nothing],
		['no plan', { plan: null, projects: false, suggestions: null }]
	])('a lost answer keeps its sentence and the focus when %s loads', async (_name, change) => {
		const { again } = await show({ suggestions: [suggestion] });
		await button('Prepare review draft: Increase monthly contributions').click();
		const data = {
			problem:
				'Could not check that the draft is prepared. Try again only if the adjustment is still in the list.',
			reload: true
		};
		await sent[0].answer(refused(data), () => again(change, data));
		const alert = region(OPTIONS).getByRole('alert');
		await expect.element(alert).toHaveTextContent(data.problem);
		await expect.element(alert).toHaveFocus();
		expect(said(OPTIONS)).toContain('Increase monthly contributions');
		expect(said(OPTIONS)).toContain('This list is from before. It may lack your last change.');
		await expect
			.element(page.getByText('The new figures could not be loaded, so these are from before.'))
			.toBeVisible();
		// A plan that did load has the last word.
		await again({ plan: numbers, projects: false, suggestions: null }, data);
		await expect.element(region(OPTIONS)).not.toBeInTheDocument();
	});

	test('those of another kind of goal go, also when the plan does not load', async () => {
		const { again } = await show({ goal: invested, suggestions: [suggestion] });
		const plan = { plan: null, projects: false, progress: null, suggestions: null };
		await again({ goal: invested, ...plan });
		expect(said(OPTIONS)).toContain('Increase monthly contributions');
		await again({ goal: savings, ...plan });
		await expect.element(region(PLAN)).toBeVisible();
		await expect.element(region(OPTIONS)).not.toBeInTheDocument();
	});

	test('none', async () => {
		await show();
		expect(said(OPTIONS)).toContain('No adjustment is needed right now.');
	});
});

test('a goal that did not load can be tried again', async () => {
	const { text } = await show({
		goal: null,
		projects: false,
		progress: null,
		suggestions: null,
		logged: null
	});
	expect(text()).toContain('Could not load this goal.');
	await button('Try again').click();
	expect(navigation.retry).toHaveBeenCalled();
	await expect.element(button('Save changes')).not.toBeInTheDocument();
});

test('another goal starts a new form', async () => {
	const { again } = await show();
	await field('Price').fill('1');
	await again(aDebt);
	await expect.element(field('Balance')).toHaveValue(2400);
	await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Credit card');
});

const everyPage: [string, object][] = [
	['savings', { suggestions }],
	['invested money', { goal: { ...invested, name: 'Pension' } }],
	['a debt', aDebt],
	[
		'a parked goal',
		{
			goal: { ...savings, status: 'paused' },
			projects: false,
			progress: null,
			suggestions: null,
			logged: null
		}
	],
	[
		'no numbers',
		{
			id: numbers.goals[0].id.toLowerCase(),
			goal: { ...savings, id: numbers.goals[0].id },
			plan: numbers,
			projects: false,
			suggestions: null,
			logged: []
		}
	],
	['nothing that loaded', { plan: null, logged: null, progress: null, suggestions: null }]
];

describe.each(everyPage)('%s', (_name, change) => {
	test('fits on a phone, with room for a finger', async () => {
		await page.viewport(390, 844);
		const { container } = await show(change);
		await expect.element(button('Save changes')).toBeVisible();
		for (const table of container.querySelectorAll('details')) table.open = true;
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
		const small = [
			...container.querySelectorAll(
				'a, button, summary, input:not([type=radio], [type=hidden]), select'
			)
		]
			.map((one) => ({ name: words(one) || one.id, height: one.getBoundingClientRect().height }))
			.filter((one) => one.height > 0 && one.height < 44);
		expect(small).toEqual([]);
	});

	test('has no English left in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		const { text } = await show(change);
		expect(text()).toMatch(/O que diz o plano/);
		expect(text()).not.toMatch(
			/\b(the|and|you|your|month|goal|interest|payment|save|money|date|amount|note|projected|planned|by|with|of|is|could|loaded)\b/i
		);
	});
});
