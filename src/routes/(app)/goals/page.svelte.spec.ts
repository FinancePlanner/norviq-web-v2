import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../layout.css';
import belowZero from '#lib/features/dashboard/goals/__fixtures__/belowZero.json';
import debt from '#lib/features/dashboard/goals/__fixtures__/debt.json';
import exact from '#lib/features/dashboard/goals/__fixtures__/exact.json';
import fourMonths from '#lib/features/dashboard/goals/__fixtures__/four-months.json';
import leftOut from '#lib/features/dashboard/goals/__fixtures__/left-out.json';
import mixedCurrencies from '#lib/features/dashboard/goals/__fixtures__/mixed-currencies.json';
import noGoals from '#lib/features/dashboard/goals/__fixtures__/noGoals.json';
import notSetUpEmpty from '#lib/features/dashboard/goals/__fixtures__/not-set-up-empty.json';
import notSetUpWithGoals from '#lib/features/dashboard/goals/__fixtures__/not-set-up-with-goals.json';
import numbers from '#lib/features/dashboard/goals/__fixtures__/numbers.json';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';
import sideBySide from '#lib/features/dashboard/goals/__fixtures__/side-by-side.json';
import spare from '#lib/features/dashboard/goals/__fixtures__/spare.json';
import type {
	MoneyPlan,
	MoneyPlanGoal,
	MoneyPlanPreviewInput,
	MoneyPlanRealNumber,
	MoneyPlanTypicalMonth
} from '#lib/features/dashboard/goals/plan-types.js';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

/** A form that is being sent, answered by hand. */
interface Sent {
	fields: [string, FormDataEntryValue][];
	answer: (result: { type: string; data: object }, update?: () => Promise<void>) => Promise<void>;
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
				fields: [...formData],
				answer: async (result: unknown, update = async () => {}) =>
					((await after) as (options: unknown) => Promise<void>)({ result, update })
			});
		});
	}
}));
const sent = forms.sent as Sent[];

const plan = (fixture: unknown) => structuredClone(fixture) as MoneyPlan;

/** The short plan with some of its first goal changed, and the other goal gone. */
function oneGoal(change: Partial<MoneyPlanGoal>): MoneyPlan {
	const p = plan(short);
	p.goals = [{ ...p.goals[0], ...change }];
	return p;
}
function realNumber(change: Partial<MoneyPlanRealNumber>, fixture: unknown = short): MoneyPlan {
	const p = plan(fixture);
	Object.assign(p.realNumber, change);
	return p;
}
function typicalMonth(change: Partial<MoneyPlanTypicalMonth>): MoneyPlan {
	const p = plan(short);
	Object.assign(p.typicalMonth!, change);
	return p;
}

async function show(
	shown: MoneyPlan | null,
	{ form = null, ...data }: { form?: unknown; notice?: string; error?: string } = {}
) {
	const screen = await render(Page, {
		data: { plan: shown, activeGoalLimit: 2, isPro: false, notice: '', error: '', ...data },
		form
	} as never);
	// So that a test about something missing does not pass on an empty page.
	const first = shown ? 'section h2' : '[role="alert"]';
	await vi.waitFor(() => expect(screen.container.querySelector(first)).not.toBeNull());
	return { ...screen, text: () => words(screen.container) };
}
const words = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();
const answer = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
const link = (name: string) => page.getByRole('link', { name, exact: true });
/** The rows of the timeline, as text. */
const rows = () => page.getByRole('list', { name: 'When you get there' }).getByRole('listitem');
/** The amount beside a label. */
const figure = (label: string) =>
	[...document.querySelectorAll('dt')]
		.filter((dt) => words(dt) === label)
		.map((dt) => words(dt.nextElementSibling!));

/** What the browser would post, caught before the form's own handler runs. */
let posted: { action: string | null; fields: [string, FormDataEntryValue][] } | null = null;
const capture = (event: SubmitEvent) => {
	event.preventDefault();
	event.stopImmediatePropagation();
	const form = event.target as HTMLFormElement;
	posted = {
		action: form.getAttribute('action'),
		fields: [...new FormData(form, event.submitter)]
	};
};
beforeEach(async () => {
	app.page.data.locale = 'en';
	posted = null;
	document.addEventListener('submit', capture, true);
	await page.viewport(1280, 900);
});
afterEach(() => document.removeEventListener('submit', capture, true));

describe('the answer', () => {
	test('short', async () => {
		const { text } = await show(plan(short));
		await expect.element(answer('€180 a month short')).toBeVisible();
		expect(text()).toContain('Your 2 goals need €694 a month. You really have €514.');
		expect(text()).toContain('74% covered');
		expect(text()).not.toContain('≈');
	});

	test('exact', async () => {
		const { text } = await show(plan(exact));
		await expect.element(answer('Just enough each month')).toBeVisible();
		expect(text()).toContain('Your 2 goals need €695 a month. You really have €695.');
		expect(text()).toContain('100% covered');
	});

	test('spare', async () => {
		const { text } = await show(plan(spare));
		await expect.element(answer('€120 a month to spare')).toBeVisible();
		expect(text()).toContain('Your 2 goals need €694 a month. You really have €814.');
		expect(text()).toContain('100% covered');
	});

	test('three goals, one goal', async () => {
		const three = await show(plan(debt));
		expect(three.text()).toContain('Your 3 goals need €748 a month.');
		await three.unmount();
		const one = await show(plan(leftOut));
		expect(one.text()).toContain('Your goal needs €417 a month. You really have €514.');
	});

	test('a goal that is done needs nothing and is not counted', async () => {
		const p = plan(short);
		p.goals[0].complete = true;
		const { text } = await show(p);
		expect(text()).toContain('Your goal needs €694 a month.');
	});

	test('nothing yet', async () => {
		const { text } = await show(plan(notSetUpEmpty));
		await expect.element(answer('What are you saving for?')).toBeVisible();
		await expect.element(link('Set up my goals')).toHaveAttribute('href', '/goals/setup');
		await expect.element(page.getByRole('list')).not.toBeInTheDocument();
		expect(text()).not.toContain('not counted');
	});

	test('goals from before the plan are named, without a yes or no', async () => {
		const p = plan(notSetUpWithGoals);
		p.parked = plan(short).parked;
		p.leftOut = plan(leftOut).leftOut;
		p.goals[1].currency = 'USD';
		const { text } = await show(p);
		await expect.element(answer('Check your numbers first')).toBeVisible();
		await expect.element(link('Set up my goals')).toHaveAttribute('href', '/goals/setup');
		await expect
			.element(link('Summer in Japan'))
			.toHaveAttribute('href', `/goals/${p.goals[0].id}`);
		expect(text()).toContain('€5,000 by Dec 2027');
		expect(text()).toContain('$20,000 by Dec 2029');
		expect(text()).toContain('Piano €4,000 by Sep 2028');
		await expect.element(link('Early retirement')).toBeVisible();
		expect(text()).not.toMatch(/covered|short|spare|late|early\b/);
		await expect.element(answer('When you get there')).not.toBeInTheDocument();
	});

	test('numbers missing', async () => {
		const { text } = await show(plan(numbers));
		await expect.element(answer('Tell us two numbers')).toBeVisible();
		await expect.element(link('Enter them now')).toHaveAttribute('href', '/goals/setup?step=2');
		// The timeline stays, without a finish.
		await expect.element(rows().first()).toHaveTextContent('Summer in Japan');
		expect(words(rows().first().element())).toBe(
			'Summer in Japan €5,000 by Dec 2027 €417 a month on its own'
		);
		expect(text()).not.toMatch(/covered|comes from/);
	});

	test('below zero', async () => {
		const { text } = await show(plan(belowZero));
		await expect.element(answer('€120 a month short of zero')).toBeVisible();
		expect(text()).toContain('Over 12 months, €1,440 more went out than came in.');
		expect(text()).toContain('Freeing up €120 a month gets you to zero.');
		await expect.element(link('See where it goes')).toHaveAttribute('href', '/expenses');
		expect(text()).not.toContain('covered');
	});

	test('below zero because of yearly costs', async () => {
		const p = realNumber(
			{ monthlyIncome: 2000, monthlySpending: 1950, yearlyCostsNotInSpending: 100, amount: -50 },
			fourMonths
		);
		p.available = -50;
		const { text } = await show(p);
		await expect.element(answer('€50 a month short of zero')).toBeVisible();
		expect(text()).toContain('Over 4 months, €200 more went out than came in.');
	});

	test('below zero after one month', async () => {
		const p = realNumber({ monthsUsed: ['2026-11'], monthlySpending: 3300, amount: -40 });
		p.available = -40;
		const { text } = await show(p);
		await expect.element(answer('€40 a month short of zero')).toBeVisible();
		expect(text()).toContain('In 1 month, €40 more went out than came in.');
		await expect.element(page.getByRole('heading', { name: 'Over 1 month' })).toBeVisible();
	});

	test.each([0, -0.3])('nothing left: %s', async (available) => {
		const p = realNumber({ monthlyIncome: 2746, amount: available });
		p.available = available;
		const { text } = await show(p);
		await expect.element(answer('Nothing left for goals each month')).toBeVisible();
		expect(text()).toContain('No goal can be funded yet.');
		await expect.element(link('See where it goes')).toHaveAttribute('href', '/expenses');
		expect(text()).not.toMatch(/Freeing up|went out|short of zero|−€0/);
		await expect.element(answer('Where your money goes')).toBeVisible();
	});

	test('no goals', async () => {
		const p = plan(noGoals);
		p.leftOut = plan(leftOut).leftOut;
		const { text } = await show(p);
		await expect.element(answer('You have €514 a month for goals')).toBeVisible();
		await expect.element(link('New goal')).toHaveAttribute('href', '/goals/new');
		expect(text()).toContain('Not counted, because there is no exchange rate: New York');
		expect(text()).toContain('Not counted, because no holding has a price: Early retirement');
	});

	test.each([
		['short', short],
		['exact', exact],
		['spare', spare],
		['belowZero', belowZero],
		['numbers', numbers],
		['noGoals', noGoals],
		['not set up, empty', notSetUpEmpty],
		['not set up, with goals', notSetUpWithGoals]
	])('has one main action for the guide: %s', async (_name, fixture) => {
		const { container } = await show(plan(fixture));
		const marked = [...container.querySelectorAll('[data-guide="goal-create"]')];
		expect(marked).toHaveLength(1);
		expect(['Set up my goals', 'New goal']).toContain(words(marked[0]));
		expect(marked[0].getAttribute('href')).toMatch(/^\/goals\/(setup|new)$/);
	});
});

describe('the timeline', () => {
	test('says in text when each goal finishes', async () => {
		await show(plan(short));
		await expect.element(rows().nth(1)).toBeVisible();
		expect(rows().elements().map(words)).toEqual([
			'Summer in Japan €5,000 by Dec 2027 €417 a month on its own Oct 2027 2 months early',
			'New kitchen €20,000 by Dec 2029 €556 a month on its own Jan 2031 13 months late'
		]);
		await expect
			.element(link('New kitchen'))
			.toHaveAttribute('href', `/goals/${short.goals[1].id}`);
	});

	test.each<[string, Partial<MoneyPlanGoal>, string]>([
		['one month late', { finishMonth: '2028-01', late: true }, 'Jan 2028 1 month late'],
		['one month early', { finishMonth: '2027-11' }, 'Nov 2027 1 month early'],
		['on time', { finishMonth: '2027-12' }, 'Dec 2027 On time'],
		['done', { complete: true, finishMonth: null, monthlyNeed: 0 }, 'by Dec 2027 Done'],
		['never', { finishMonth: null, late: true }, 'on its own Not at this pace'],
		[
			'date passed',
			{ datePassed: true, targetMonth: '2026-10', finishMonth: '2027-10', late: true },
			'Oct 2027 The date has passed'
		],
		['far beyond the scale', { finishMonth: '2061-03', late: true }, 'Mar 2061 399 months late'],
		['invested', { kind: 'invest', isEstimate: true }, 'Oct 2027 2 months early, estimate']
	])('%s', async (_name, change, expected) => {
		await show(oneGoal(change));
		await expect.element(rows().first()).toBeVisible();
		expect(words(rows().first().element())).toMatch(new RegExp(`${expected}$`));
	});

	test('a debt says what comes on top of the payment', async () => {
		await show(plan(debt));
		await expect.element(rows().nth(1)).toBeVisible();
		expect(words(rows().nth(1).element())).toBe(
			'Credit card €2,400 to clear by Dec 2027 €160 a month on top of the €60 you pay Dec 2027 On time'
		);
	});

	test('one goal needs the same in its row as in the answer', async () => {
		const p = oneGoal({ monthlyNeed: 694.44 });
		Object.assign(p, { available: 514.6, need: 694.44, difference: -179.84 });
		const { text } = await show(p);
		expect(text()).toContain('Your goal needs €695 a month. You really have €515.');
		expect(words(rows().first().element())).toContain('€695 a month on its own');
	});

	test('one debt needs the same in its row as in the answer', async () => {
		const p = plan(debt);
		p.goals = [p.goals[1]];
		p.goals[0].monthlyNeed = p.goals[0].debt!.newMoney = 160.3;
		Object.assign(p, { available: 100.6, need: 160.3, difference: -59.7, coveragePercent: 62 });
		const { text } = await show(p);
		expect(text()).toContain('Your goal needs €161 a month. You really have €101.');
		expect(words(rows().first().element())).toContain('€161 a month on top of the €60 you pay');
	});

	test('hides the drawing from screen readers', async () => {
		const { container } = await show(plan(short));
		const drawn = [...container.querySelectorAll('.track, .scale')];
		expect(drawn).toHaveLength(3);
		for (const element of drawn) expect(element.closest('[aria-hidden="true"]')).not.toBeNull();
	});

	test('draws the years, the bars and no bar without a finish', async () => {
		const first = await show(plan(short));
		expect([...first.container.querySelectorAll('.tick')].map(words)).toEqual([
			'2027',
			'2028',
			'2029',
			'2030',
			'2031'
		]);
		expect(first.container.querySelectorAll('.bar')).toHaveLength(3);
		expect(first.container.querySelectorAll('.bar.late')).toHaveLength(1);
		await first.unmount();
		const unknown = await show(plan(numbers));
		expect(unknown.container.querySelectorAll('.bar')).toHaveLength(0);
		await unknown.unmount();
		const broke = await show(plan(belowZero));
		expect(broke.container.querySelectorAll('.bar')).toHaveLength(0);
		expect(broke.container.querySelectorAll('.date')).toHaveLength(2);
	});

	test('explains the line and how the money is shared', async () => {
		const nearest = await show(plan(short));
		expect(nearest.text()).toContain(
			'All your money goes to the goal with the nearest date first. The gold line is the date you set.'
		);
		await nearest.unmount();
		const shared = await show(plan(sideBySide));
		expect(shared.text()).toContain('Every goal gets a share each month.');
		await shared.unmount();
		// Without money there is nothing to share.
		const none = await show(plan(belowZero));
		expect(none.text()).toContain('The gold line is the date you set.');
		expect(none.text()).not.toContain('All your money');
	});

	test('converted amounts carry ≈, the price of a goal does not', async () => {
		const { text } = await show(plan(mixedCurrencies));
		await expect.element(answer('≈ €97 a month to spare')).toBeVisible();
		expect(text()).toContain('Your 2 goals need ≈ €417 a month. You really have ≈ €514.');
		await expect.element(answer('Where your ≈ €514 comes from')).toBeVisible();
		const [own, foreign] = rows().elements().map(words);
		expect(own).toContain('€417 a month on its own');
		expect(own).not.toContain('≈');
		expect(foreign).toContain('$3,000 by Jun 2029 ≈ €91 a month on its own');
	});
});

describe('parked goals', () => {
	test('can be made active one by one', async () => {
		const p = plan(short);
		const { text } = await show(p);
		expect(text()).toContain('Parked goals cost nothing until you make them active.');
		await expect.element(link('Piano')).toHaveAttribute('href', `/goals/${p.parked[0].id}`);
		await page.getByRole('button', { name: 'Make active: Electric car' }).click();
		expect(posted).toEqual({
			action: '?/status',
			fields: [
				['goalId', p.parked[1].id],
				['status', 'active']
			]
		});
	});

	test('stay when no goal is active', async () => {
		const p = plan(noGoals);
		p.parked = plan(short).parked;
		await show(p);
		await expect.element(link('Piano')).toBeVisible();
		await expect.element(page.getByText('The gold line')).not.toBeInTheDocument();
	});

	test('none, no list', async () => {
		await show(plan(debt));
		await expect.element(page.getByText('Parked')).not.toBeInTheDocument();
	});
});

describe('where the money comes from', () => {
	test('the year behind the number', async () => {
		const { text } = await show(plan(short));
		await expect.element(answer('Where your €514 comes from')).toBeVisible();
		await expect.element(page.getByRole('heading', { name: 'Last 12 months' })).toBeVisible();
		expect(figure('Money in, after tax')).toEqual(['€39,120']);
		expect(figure('What you spent')).toEqual(['€32,952']);
		expect(figure('Left over')).toEqual(['€6,168']);
		expect(figure('A month, on average')).toEqual(['€514']);
		expect(figure('Yearly costs not in your spending')).toEqual([]);
		expect(text()).toContain('You guessed €700. The real number is €186 lower.');
		expect(text()).toContain(
			'You also put €300 a month aside for the future. It counts as money for goals.'
		);
		expect(text()).not.toContain('on top');
	});

	test('four months are four months', async () => {
		await show(realNumber({ yearlyCostsNotInSpending: 100, amount: 414 }, fourMonths));
		await expect.element(page.getByRole('heading', { name: 'Over 4 months' })).toBeVisible();
		expect(figure('Money in, after tax')).toEqual(['€13,040']);
		expect(figure('Yearly costs not in your spending')).toEqual(['€400']);
		expect(figure('Left over')).toEqual(['€1,656']);
	});

	test('money added by hand is named apart from the real number', async () => {
		const { text } = await show(plan(spare));
		await expect.element(answer('Where your €514 comes from')).toBeVisible();
		expect(text()).toContain(
			'You add €300 a month on top. That makes €814 a month for your goals.'
		);
	});

	test.each([
		[328, 'You guessed €328. The real number is €186 higher.'],
		[513.6, 'You guessed right.']
	])('a guess of %s', async (guess, sentence) => {
		const { text } = await show(realNumber({ guess, guessDifference: 514 - guess }));
		expect(text()).toContain(sentence);
	});

	test('no guess, no sentence', async () => {
		const { text } = await show(realNumber({ guess: null, guessDifference: null }));
		expect(text()).not.toContain('guessed');
	});

	test.each([null, 0])('nothing put aside for the future: %s', async (futureYou) => {
		const { text } = await show(realNumber({ futureYou }));
		await expect.element(answer('Where your €514 comes from')).toBeVisible();
		expect(text()).not.toContain('aside for the future');
	});

	test('an entered spending says nothing about what was put aside', async () => {
		const { text } = await show(realNumber({ spendingSource: 'entered' }));
		await expect.element(answer('Where your €514 comes from')).toBeVisible();
		expect(text()).not.toContain('aside for the future');
	});

	test('asks whether the salary of the budget is right', async () => {
		const { text } = await show(plan(short));
		expect(text()).toContain('Your income comes from the salary in your budget. Is it right?');
		await expect.element(link('Change')).toHaveAttribute('href', '/goals/setup?step=2');
		await page.getByRole('button', { name: "Yes, it's right" }).click();
		expect(posted).toEqual({
			action: '?/confirmIncome',
			fields: [
				['currency', 'EUR'],
				['monthlyIncome', '3260']
			]
		});
	});

	test('asks again after a year', async () => {
		const { text } = await show(
			realNumber({
				incomeSource: 'entered',
				incomeConfirmedAt: '2025-12-30T12:00:00Z',
				askIncomeAgain: true
			})
		);
		expect(text()).toContain('You confirmed your income on 30 December 2025. Still right?');
	});

	test('does not ask about an income confirmed this year', async () => {
		await show(plan(belowZero));
		await expect
			.element(page.getByRole('button', { name: "Yes, it's right" }))
			.not.toBeInTheDocument();
	});

	test('a number below zero', async () => {
		await show(plan(belowZero));
		await expect.element(answer('Where your money goes')).toBeVisible();
		expect(figure('Left over')).toEqual(['−€1,440']);
	});
});

describe('a typical month', () => {
	const parts = () =>
		[...document.querySelectorAll<HTMLElement>('.month-bar > *')].map((part) => part.dataset.part);

	test('adds up to the take-home pay', async () => {
		const { text } = await show(plan(short));
		await expect
			.element(page.getByRole('heading', { name: 'A typical month: Take-home €3,260' }))
			.toBeVisible();
		expect(figure('Fundamentals')).toEqual(['€1,746']);
		expect(figure('Fun')).toEqual(['€750']);
		expect(figure('Other')).toEqual([]);
		expect(figure('Yearly and unplanned costs')).toEqual(['€250']);
		expect(figure('Really left')).toEqual(['€514']);
		expect(text()).toContain(
			"A normal month seems to leave €764. Costs that don't come every month take €250 of it."
		);
		expect(parts()).toEqual(['fundamentals', 'fun', 'gap', 'left']);
	});

	test('other costs only when there are any', async () => {
		await show(typicalMonth({ other: 64 }));
		await expect.element(page.getByText('Really left')).toBeVisible();
		expect(figure('Other')).toEqual(['€64']);
		expect(figure('Really left')).toEqual(['€514']);
	});

	test('stays whole when less than nothing is left', async () => {
		const p = realNumber({ monthlyIncome: 3260, monthlySpending: 3380 }, belowZero);
		const { container, text } = await show(p);
		await expect.element(page.getByText('Really left')).toBeVisible();
		expect(figure('Really left')).toEqual(['−€120']);
		expect(parts()).toEqual(['fundamentals', 'fun', 'gap']);
		const bar = container.querySelector('.month-bar')!;
		expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
		expect(text()).toContain("Costs that don't come every month come to €884.");
		expect(text()).not.toContain('of it');
	});

	test('a month like the year', async () => {
		const p = realNumber({ amount: 764 });
		const { text } = await show(p);
		expect(text()).toContain('A normal month matches the year.');
		expect(figure('Yearly and unplanned costs')).toEqual([]);
		expect(figure('Really left')).toEqual(['€764']);
		expect(parts()).toEqual(['fundamentals', 'fun', 'left']);
	});

	test('a year that keeps more than the plan', async () => {
		const { text } = await show(realNumber({ amount: 900 }));
		expect(text()).toContain('Over the year you keep more: €900 a month, on average.');
		expect(figure('Yearly and unplanned costs')).toEqual([]);
		expect(figure('Really left')).toEqual([]);
		expect(figure('Left')).toEqual(['€764']);
		expect(parts()).toEqual(['fundamentals', 'fun', 'left']);
	});

	test('a plan further below zero than the year', async () => {
		const p = realNumber({ amount: -20 });
		p.typicalMonth!.fun = 1564;
		const { text } = await show(p);
		expect(figure('Left')).toEqual(['−€50']);
		expect(text()).toContain('Over the year you are €20 a month short, on average.');
	});

	test('a plan below zero in a year that breaks even', async () => {
		const p = realNumber({ amount: 0.3 });
		p.typicalMonth!.fun = 1564;
		const { text } = await show(p);
		expect(figure('Left')).toEqual(['−€50']);
		expect(text()).toContain('Over the year you break even.');
		expect(text()).not.toContain('keep more');
	});

	test('a match by the server is a match, also when rounding is 1 off', async () => {
		const p = realNumber({ amount: 764.5 });
		Object.assign(p.typicalMonth!, { takeHome: 3260.4, fundamentals: 1745.9, gap: 0 });
		const { text } = await show(p);
		expect(text()).toContain('A normal month matches the year.');
		expect(figure('Really left')).toEqual(['€764']);
		expect(figure('Yearly and unplanned costs')).toEqual([]);
	});

	test('a budget with another income than the year', async () => {
		const { text } = await show(realNumber({ monthlyIncome: 3500 }));
		expect(text()).toContain('Your budget counts on €3,260 a month. Your real number uses €3,500.');
		expect(figure('Yearly and unplanned costs')).toEqual([]);
		expect(figure('Really left')).toEqual([]);
		expect(figure('Left')).toEqual(['€764']);
		expect(parts()).toEqual(['fundamentals', 'fun', 'left']);
		expect(text()).not.toMatch(/A normal month|Over the year/);
	});

	test('converted amounts carry ≈', async () => {
		const p = plan(short);
		p.approximate = true;
		const first = await show(p);
		expect(figure('A month, on average')).toEqual(['≈ €514']);
		expect(figure('Really left')).toEqual(['≈ €514']);
		expect(figure('Fun')).toEqual(['€750']);
		await first.unmount();
		p.realNumber.amount = 900;
		const { text } = await show(p);
		expect(figure('Left')).toEqual(['≈ €764']);
		expect(text()).toContain('Over the year you keep more: ≈ €900 a month, on average.');
	});

	test('unknown, no section', async () => {
		const p = plan(short);
		p.typicalMonth = null;
		await show(p);
		await expect.element(answer('Where your €514 comes from')).toBeVisible();
		await expect.element(page.getByText('A typical month')).not.toBeInTheDocument();
	});
});

/** What the server says to €181 more a month. */
function covered(): MoneyPlan {
	const p = plan(exact);
	Object.assign(p, { extraPerMonth: 181, available: 695, difference: 0.56 });
	p.goals.forEach((goal, i) => (goal.id = short.goals[i].id));
	return p;
}

/** The page with a clock that only moves by hand. */
async function open(shown: MoneyPlan, more: Parameters<typeof show>[1] = {}) {
	const screen = await show(shown, more);
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	return screen;
}

describe('try a change', () => {
	const KITCHEN = short.goals[1].id;
	const JAPAN = short.goals[0].id;

	/** What the preview was asked, each answered by hand. */
	let asked: {
		input: MoneyPlanPreviewInput;
		signal: AbortSignal;
		answer: (body: unknown, status?: number) => Promise<void>;
	}[];
	beforeEach(() => {
		asked = [];
		const real = window.fetch.bind(window);
		vi.spyOn(window, 'fetch').mockImplementation((url, init) => {
			if (url !== '/goals/preview') return real(url, init);
			return new Promise((resolve) => {
				asked.push({
					input: JSON.parse(init!.body as string) as MoneyPlanPreviewInput,
					signal: init!.signal!,
					answer: async (body, status = 200) => {
						resolve(Response.json(body, { status }));
						await vi.advanceTimersByTimeAsync(0);
					}
				});
			});
		});
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	const waited = () => vi.advanceTimersByTimeAsync(250);
	const dial = (name: string) => page.getByRole('slider', { name });
	const use = (name: string) => page.getByRole('button', { name: `Use this: ${name}` });
	const MONEY = 'Money for goals each month';
	/** As a drag does: the value, and an input event. */
	async function move(name: string, value: number) {
		const input = dial(name).element() as HTMLInputElement;
		input.value = String(value);
		input.dispatchEvent(new Event('input', { bubbles: true }));
		await tick();
	}
	/** How far a dial is below the heading of its section. The page above it may change. */
	const below = (name: string) =>
		dial(name).element().getBoundingClientRect().top -
		page.getByRole('heading', { name: 'Try a change' }).element().getBoundingClientRect().top;
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const says = (name: string) => dial(name).element().getAttribute('aria-valuetext');

	test('starts at the saved plan, with what each dial can do alone', async () => {
		const { container, text } = await open(plan(short));
		expect(says(MONEY)).toBe('€514');
		expect(says('New kitchen: Price')).toBe('€20,000');
		expect(says('New kitchen: Date')).toBe('Dec 2029');
		expect(text()).toContain(
			'Nothing is saved until you press Save. The gold line is where everything is covered.'
		);
		expect(text()).toContain('€181 more a month covers everything.');
		expect(text()).toContain('At €13,500, everything is covered.');
		expect(text()).toContain('By Jan 2031, everything is covered.');
		expect(container.querySelectorAll('.mark')).toHaveLength(3);
		await expect.element(button('Save changes')).not.toBeInTheDocument();
		await waited();
		expect(asked).toHaveLength(0);
	});

	test('shows the changed plan and keeps what is saved', async () => {
		const { container, text } = await open(plan(short));
		await use(MONEY).click();
		expect(says(MONEY)).toBe('€695');
		expect(text()).toContain('Nothing is saved yet.');
		await expect.element(answer('€180 a month short')).toBeVisible();
		await waited();
		expect(asked.map((call) => call.input)).toEqual([{ settings: { extraPerMonth: 181 } }]);
		await asked[0].answer(covered());
		await expect.element(answer('€1 a month to spare')).toHaveAttribute('aria-live', 'polite');
		expect(text()).toContain('100% covered');
		expect(words(rows().nth(1).element())).toContain('Dec 2029 On time');
		expect(text().match(/Everything is covered\./g)).toHaveLength(3);
		expect(container.querySelector('.mark')).toBeNull();
		await expect.element(link('Piano')).toBeVisible();
		await expect.element(answer('Where your €514 comes from')).toBeVisible();
		expect(text()).not.toContain('on top. That makes');
	});

	const line = () => page.getByTestId('try-result');
	const gold = page.getByText('The gold line is where everything is covered.');

	test('says the result beside Save, once the figures are there', async () => {
		const { container } = await open(plan(short));
		await move(MONEY, 181);
		await expect.element(line()).toHaveTextContent(/^Nothing is saved yet\.$/);
		await waited();
		await asked[0].answer(covered());
		await expect
			.element(line())
			.toHaveTextContent(/^€1 a month to spare\. Nothing is saved yet\.$/);
		// The heading at the top reads it out already.
		const live = [...container.querySelectorAll('[aria-live], [role="status"]')];
		expect(live.filter((element) => element.textContent?.includes('to spare'))).toHaveLength(1);
		await move(MONEY, 160);
		await expect.element(line()).toHaveTextContent(/^Nothing is saved yet\.$/);
		await waited();
		const p = plan(short);
		Object.assign(p, { extraPerMonth: 160, available: 674, difference: -20.4, extraToCover: 21 });
		await asked[1].answer(p);
		await expect.element(line()).toHaveTextContent('€20 a month short. Nothing is saved yet.');
		await move(MONEY, 170);
		await waited();
		await asked[2].answer({ problem: 'x' }, 500);
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(line()).toHaveTextContent(/^Nothing is saved yet\.$/);
	});

	test('hides what the last figures said until the new ones are there', async () => {
		await page.viewport(390, 900);
		await open(plan(short));
		const money = page.getByText('€181 more a month covers everything.');
		const price = page.getByText('At €13,500, everything is covered.');
		await expect.element(price).toBeVisible();
		const before = below('New kitchen: Date');
		await use(MONEY).click();
		await expect.element(money).not.toBeVisible();
		await expect.element(price).not.toBeVisible();
		await expect.element(use('New kitchen: Price')).not.toBeInTheDocument();
		await expect.element(dial('New kitchen: Price')).toHaveAccessibleDescription('');
		expect(below('New kitchen: Date')).toBe(before);
		await waited();
		await asked[0].answer({ problem: 'x' }, 500);
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(price).not.toBeVisible();
		await button('Undo changes').click();
		await expect.element(price).toBeVisible();
		await expect.element(use('New kitchen: Price')).toBeVisible();
	});

	test('explains the gold line only when there is one', async () => {
		await page.viewport(390, 900);
		await open(plan(short));
		await expect.element(gold).toBeVisible();
		const before = [MONEY, 'New kitchen: Date'].map(below);
		await move(MONEY, 181);
		await waited();
		await asked[0].answer(covered());
		await expect.element(gold).not.toBeVisible();
		await expect.element(page.getByText('Nothing is saved until you press Save.')).toBeVisible();
		expect([MONEY, 'New kitchen: Date'].map(below)).toEqual(before);
	});

	test('a saved plan that becomes short in a try explains its gold line', async () => {
		await page.viewport(390, 900);
		await open(plan(spare));
		await expect.element(gold).not.toBeVisible();
		const before = below(MONEY);
		await move(MONEY, 0);
		await waited();
		const p = plan(short);
		p.goals.forEach((goal, i) => (goal.id = spare.goals[i].id));
		await asked[0].answer(p);
		await expect.element(gold).toBeVisible();
		expect(below(MONEY)).toBe(before);
	});

	test('the answer and the timeline are busy while new figures come', async () => {
		const { container } = await open(plan(short));
		const busy = () =>
			container.querySelectorAll('.answer[aria-busy=true], .timeline[aria-busy=true]');
		expect(busy()).toHaveLength(0);
		await move(MONEY, 181);
		expect(busy()).toHaveLength(2);
		await waited();
		await asked[0].answer(covered());
		await expect.element(answer('€1 a month to spare')).toBeVisible();
		expect(busy()).toHaveLength(0);
	});

	test('"Use this" is large enough to touch', async () => {
		app.page.data.locale = 'pt-PT';
		await open(plan(short));
		const box = page.getByRole('button', { name: /^Usar: Dinheiro/ });
		await expect.element(box).toBeVisible();
		const { width, height } = box.element().getBoundingClientRect();
		expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
	});

	/** A try of €100 more a month, with Save pressed. */
	async function saving() {
		const screen = await open(plan(short));
		await move(MONEY, 100);
		await waited();
		const p = plan(short);
		Object.assign(p, { extraPerMonth: 100, available: 614, difference: -80, extraToCover: 81 });
		await asked[0].answer(p);
		await expect.element(use('New kitchen: Price')).toBeVisible();
		await button('Save changes').click();
		await expect.element(dial(MONEY)).toBeDisabled();
		return screen;
	}

	describe('while it is being saved', () => {
		beforeEach(() => {
			sent.length = 0;
			document.removeEventListener('submit', capture, true);
		});

		test('nothing can change', async () => {
			await saving();
			for (const slider of page.getByRole('slider').all())
				await expect.element(slider).toBeDisabled();
			await expect.element(page.getByRole('combobox', { name: 'Goal' })).toBeDisabled();
			await expect.element(use('New kitchen: Price')).toBeDisabled();
			await expect.element(button('Undo changes')).toBeDisabled();
			await expect.element(button('Save changes')).toHaveAttribute('aria-disabled', 'true');
			await expect.element(button('Save changes')).toHaveFocus();
			await userEvent.keyboard('{Enter}');
			expect(sent.map((form) => form.fields)).toEqual([
				[
					['currency', 'EUR'],
					['extraPerMonth', '100']
				]
			]);
		});

		test('a refusal gives everything back', async () => {
			await saving();
			await sent[0].answer({ type: 'failure', data: { problem: 'x' } });
			await expect.element(dial(MONEY)).toBeEnabled();
			await expect.element(button('Undo changes')).toBeEnabled();
			await expect.element(button('Save changes')).not.toHaveAttribute('aria-disabled', 'true');
			await expect.element(button('Save changes')).toHaveFocus();
			expect(says(MONEY)).toBe('€614');
		});

		test('the saved plan gives the focus to the first dial', async () => {
			const { rerender } = await saving();
			await sent[0].answer({ type: 'success', data: { done: 'x' } }, async () => {
				await rerender({ data: { plan: covered(), notice: '', error: '' } } as never);
			});
			await expect.element(button('Save changes')).not.toBeInTheDocument();
			await expect.element(dial(MONEY)).toBeEnabled();
			await expect.element(dial(MONEY)).toHaveFocus();
			await expect.element(dial(MONEY)).toHaveValue('181');
		});
	});

	test('asks once, with every change so far', async () => {
		await open(plan(short));
		for (const extra of [10, 20, 30]) await move(MONEY, extra);
		await move('New kitchen: Price', 18_000);
		expect(says(MONEY)).toBe('€544');
		await waited();
		expect(asked.map((call) => call.input)).toEqual([
			{ settings: { extraPerMonth: 30 }, goals: [{ id: KITCHEN, targetAmount: 18_000 }] }
		]);
	});

	test('marks follow the try, scales do not', async () => {
		await open(plan(short));
		await move(MONEY, 100);
		await waited();
		const p = plan(short);
		Object.assign(p, { extraPerMonth: 100, available: 614, difference: -80, extraToCover: 81 });
		p.goals[1].highestPrice = 17_100;
		await asked[0].answer(p);
		await expect.element(page.getByText('€81 more a month covers everything.')).toBeVisible();
		await expect.element(page.getByText('At €17,100, everything is covered.')).toBeVisible();
		await expect.element(dial(MONEY)).toHaveAttribute('max', '362');
		await expect.element(dial('New kitchen: Price')).toHaveAttribute('max', '40000');
	});

	test('a mark past the end of the scale is said, not offered', async () => {
		const { container } = await open(plan(short));
		await move('New kitchen: Price', 40_000);
		await waited();
		const p = plan(short);
		Object.assign(p, { difference: -736, coveragePercent: 41, extraToCover: 737 });
		await asked[0].answer(p);
		await expect.element(page.getByText('€737 more a month covers everything.')).toBeVisible();
		await expect.element(use(MONEY)).not.toBeInTheDocument();
		expect(container.querySelectorAll('.mark')).toHaveLength(2);
	});

	test('a goal no price or date can save', async () => {
		const { container, text } = await open(plan(short));
		await page.getByRole('combobox', { name: 'Goal' }).selectOptions('Summer in Japan');
		expect(says('Summer in Japan: Price')).toBe('€5,000');
		expect(text().match(/This alone isn't enough\./g)).toHaveLength(2);
		expect(container.querySelectorAll('.mark')).toHaveLength(1);
		await expect.element(use('Summer in Japan: Price')).not.toBeInTheDocument();
		await waited();
		expect(asked).toHaveLength(0);
	});

	test('another goal drops the price and the date, not the money', async () => {
		await open(plan(short));
		await move(MONEY, 50);
		await move('New kitchen: Date', 40);
		expect(says('New kitchen: Date')).toBe('Apr 2030');
		const menu = page.getByRole('combobox', { name: 'Goal' });
		await menu.selectOptions('Summer in Japan');
		await waited();
		expect(asked.map((call) => call.input)).toEqual([{ settings: { extraPerMonth: 50 } }]);
		await move('Summer in Japan: Price', 4000);
		await waited();
		expect(asked[1].input.goals).toEqual([{ id: JAPAN, targetAmount: 4000 }]);
		await menu.selectOptions('New kitchen');
		await move(MONEY, 0);
		await expect.element(button('Undo changes')).not.toBeInTheDocument();
	});

	test('one goal has no menu, and nothing speaks of more', async () => {
		const p = plan(short);
		p.goals = [p.goals[1]];
		const { text } = await open(p);
		await expect.element(dial('New kitchen: Price')).toBeVisible();
		await expect.element(page.getByRole('combobox')).not.toBeInTheDocument();
		expect(text()).not.toMatch(/both/i);
	});

	test('a failure keeps the last figures', async () => {
		await open(plan(short));
		await move(MONEY, 181);
		await waited();
		await asked[0].answer(covered());
		await expect.element(answer('€1 a month to spare')).toBeVisible();
		await move(MONEY, 200);
		await waited();
		await asked[1].answer({ problem: 'Too many requests' }, 429);
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Could not work that out. Try again.');
		await expect.element(answer('€1 a month to spare')).toBeVisible();
		expect(says(MONEY)).toBe('€714');
	});

	test('signed out: a way back in', async () => {
		await open(plan(short));
		await move(MONEY, 181);
		await waited();
		await asked[0].answer({ problem: 'x' }, 401);
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Your session expired. Sign in and try again.');
		await expect.element(link('Sign in')).toHaveAttribute('href', '/login?next=%2Fgoals');
		await expect.element(answer('€180 a month short')).toBeVisible();
	});

	test('undo returns to the saved plan without a request', async () => {
		await open(plan(short));
		await use(MONEY).click();
		await waited();
		await asked[0].answer(covered());
		await button('Undo changes').click();
		await expect.element(answer('€180 a month short')).toBeVisible();
		expect(says(MONEY)).toBe('€514');
		await expect.element(dial(MONEY)).toHaveValue('0');
		await expect.element(button('Undo changes')).not.toBeInTheDocument();
		// The button that had the focus is gone.
		await expect.element(dial(MONEY)).toHaveFocus();
		await waited();
		expect(asked).toHaveLength(1);
	});

	test('a dial back at the saved value is not a change', async () => {
		await open(plan(short));
		await move(MONEY, 10);
		await move(MONEY, 0);
		await expect.element(button('Save changes')).not.toBeInTheDocument();
		await waited();
		expect(asked).toHaveLength(0);
	});

	test('saves only what was touched', async () => {
		await open(plan(short));
		await use(MONEY).click();
		await button('Save changes').click();
		expect(posted).toEqual({
			action: '?/saveTry',
			fields: [
				['currency', 'EUR'],
				['extraPerMonth', '181']
			]
		});
		await button('Undo changes').click();
		await use('New kitchen: Date').click();
		await button('Save changes').click();
		expect(posted?.fields).toEqual([
			['currency', 'EUR'],
			['goalId', KITCHEN],
			['targetDate', '2031-01-31']
		]);
		await move('New kitchen: Price', 15_000);
		await button('Save changes').click();
		expect(posted?.fields).toEqual([
			['currency', 'EUR'],
			['goalId', KITCHEN],
			['targetAmount', '15000'],
			['targetDate', '2031-01-31']
		]);
	});

	test('follows a plan that was saved', async () => {
		const { rerender } = await open(plan(short));
		await move(MONEY, 181);
		await waited();
		await asked[0].answer(covered());
		const saved = covered();
		saved.goals[0].name = 'Winter in Japan';
		(button('Save changes').element() as HTMLElement).focus();
		await rerender({ data: { plan: saved, notice: '', error: '' } } as never);
		await expect.element(link('Winter in Japan')).toBeVisible();
		await expect.element(button('Save changes')).not.toBeInTheDocument();
		await expect.element(dial(MONEY)).toHaveValue('181');
		await expect.element(dial(MONEY)).toHaveFocus();
		expect(says(MONEY)).toBe('€695');
		await waited();
		expect(asked).toHaveLength(1);
	});

	test('stops asking when the page goes away', async () => {
		const { unmount } = await open(plan(short));
		await move(MONEY, 10);
		await waited();
		await move(MONEY, 20);
		await unmount();
		expect(asked[0].signal.aborted).toBe(true);
		await waited();
		expect(asked).toHaveLength(1);
	});

	test('works with the arrow keys', async () => {
		await open(plan(short));
		(dial('New kitchen: Price').element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowLeft}');
		expect(says('New kitchen: Price')).toBe('€19,950');
		(dial('New kitchen: Date').element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowRight}');
		expect(says('New kitchen: Date')).toBe('Jan 2030');
		await waited();
		expect(asked[0].input).toEqual({
			goals: [{ id: KITCHEN, targetAmount: 19_950, targetDate: '2030-01-31' }]
		});
	});

	test('a saved value between two steps is shown as it is', async () => {
		const p = plan(short);
		p.extraPerMonth = 20.4;
		p.available = 534.4;
		p.goals[1].targetAmount = 20_010;
		const { text } = await open(p);
		expect(says(MONEY)).toBe('€534');
		expect(says('New kitchen: Price')).toBe('€20,010');
		expect(text()).toContain('€20,010');
		await waited();
		expect(asked).toHaveLength(0);
	});

	test('a date still to come leaves the price free, also before the open month', async () => {
		const p = plan(short);
		p.goals[1].targetMonth = '2026-12';
		await open(p);
		await expect.element(dial('New kitchen: Price')).toBeEnabled();
		await expect.element(page.getByText('Choose a new date first.')).not.toBeInTheDocument();
	});

	test('a date that has passed comes before the price', async () => {
		const p = plan(short);
		Object.assign(p.goals[1], { datePassed: true, targetMonth: '2026-10', highestPrice: 13_500 });
		const { text } = await open(p);
		expect(says('New kitchen: Date')).toBe('Oct 2026');
		await expect.element(dial('New kitchen: Price')).toBeDisabled();
		await expect
			.element(dial('New kitchen: Price'))
			.toHaveAccessibleDescription("This goal's date has passed. Choose a new date first.");
		await expect.element(use('New kitchen: Price')).not.toBeInTheDocument();
		await move('New kitchen: Date', 12);
		await expect.element(dial('New kitchen: Price')).toBeEnabled();
		expect(text()).not.toContain('Choose a new date first.');
		await move('New kitchen: Price', 15_000);
		await waited();
		expect(asked[0].input.goals).toEqual([
			{ id: KITCHEN, targetAmount: 15_000, targetDate: '2027-12-31' }
		]);
	});

	test('an open month that is over needs a new date too', async () => {
		const p = plan(short);
		Object.assign(p, { calculatedAt: '2027-02-03T12:00:00Z' });
		p.goals[1].targetMonth = '2027-01';
		await open(p);
		await expect.element(dial('New kitchen: Price')).toBeDisabled();
	});

	test('a debt has no price', async () => {
		await open(plan(debt));
		await page.getByRole('combobox', { name: 'Goal' }).selectOptions('Credit card');
		await expect.element(dial('Credit card: Date')).toBeVisible();
		expect(page.getByRole('slider').elements()).toHaveLength(2);
	});

	test.each([
		['exact', exact],
		['spare', spare]
	])('everything covered: %s', async (_name, fixture) => {
		const { container, text } = await open(plan(fixture));
		expect(text().match(/Everything is covered\./g)).toHaveLength(3);
		await expect.element(gold).not.toBeVisible();
		expect(container.querySelector('.mark')).toBeNull();
	});

	test.each([
		['belowZero', () => plan(belowZero)],
		['numbers', () => plan(numbers)],
		['noGoals', () => plan(noGoals)],
		['not set up', () => plan(notSetUpWithGoals)],
		['only finished goals', () => oneGoal({ complete: true })]
	])('not shown: %s', async (_name, make) => {
		await open(make());
		await expect.element(answer('Try a change')).not.toBeInTheDocument();
	});

	test('in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		const { text } = await open(plan(short));
		await expect.element(answer('Experimente uma mudança')).toBeVisible();
		expect(text()).toContain('Com mais 181 € por mês, fica tudo coberto.');
		await move('Dinheiro para objetivos por mês', 181);
		expect(text()).toContain('Ainda nada foi guardado.');
		await expect.element(button('Guardar alterações')).toBeVisible();
		await expect.element(button('Anular alterações')).toBeVisible();
		expect(text()).toContain('Guarde ou anule primeiro a sua alteração.');
	});

	test('the order waits until the try is saved or undone', async () => {
		await open(plan(short));
		await move(MONEY, 10);
		const sideways = button('Side by side');
		await expect.element(sideways).toBeDisabled();
		await expect.element(sideways).toHaveAccessibleDescription('Save or undo your change first.');
		await button('Undo changes').click();
		await expect.element(sideways).toBeEnabled();
	});
});

describe('the order', () => {
	const order = (name: string) => page.getByRole('button', { name, exact: true });

	test('is saved at once', async () => {
		await show(plan(short));
		await expect.element(order('One after the other')).toHaveAttribute('aria-pressed', 'true');
		await expect.element(order('Side by side')).toHaveAttribute('aria-pressed', 'false');
		await order('One after the other').click();
		expect(posted).toBeNull();
		await order('Side by side').click();
		expect(posted).toEqual({
			action: '?/order',
			fields: [
				['currency', 'EUR'],
				['fundingOrder', 'side_by_side']
			]
		});
	});

	test('shows the other order too', async () => {
		await show(plan(sideBySide));
		await expect.element(order('Side by side')).toHaveAttribute('aria-pressed', 'true');
		await order('One after the other').click();
		expect(posted?.fields).toContainEqual(['fundingOrder', 'nearest_first']);
	});

	test('needs two goals that are not done', async () => {
		const p = plan(short);
		p.goals[0].complete = true;
		await show(p);
		await expect.element(answer('When you get there')).toBeVisible();
		await expect.element(order('Side by side')).not.toBeInTheDocument();
	});
});

describe('notes', () => {
	test('few months are named', async () => {
		const { text } = await show(plan(fourMonths));
		expect(text()).toContain(
			'Based on 4 months, August to November. Costs that come once a year are probably missing.'
		);
		expect(text()).toContain(
			'Months without spending are not counted: December 2025 to July 2026.'
		);
	});

	test('one month, and months apart', async () => {
		const one = await show(realNumber({ monthsUsed: ['2026-11'] }));
		expect(one.text()).toContain('Based on 1 month, November.');
		await one.unmount();
		const apart = await show(realNumber({ monthsUsed: ['2026-03', '2026-06', '2026-11'] }));
		expect(apart.text()).toContain('Based on 3 months, March, June, November.');
	});

	test('a whole year with nothing to say has no notes', async () => {
		const { container } = await show(plan(short));
		await expect.element(answer('€180 a month short')).toBeVisible();
		expect(container.querySelector('.notes')).toBeNull();
	});

	test.each<[string, (p: MoneyPlan) => void, string]>([
		[
			'months without a rate',
			(p) => (p.realNumber.monthsWithoutRate = ['2026-05']),
			'Months without an exchange rate are not counted: May.'
		],
		[
			'months with an amount too large',
			(p) => (p.realNumber.monthsWithAmountTooLarge = ['2026-05', '2026-06']),
			'Months with an amount that is too large: May, June.'
		],
		[
			'months with a guessed currency',
			(p) => (p.realNumber.monthsWithGuessedCurrency = ['2026-05']),
			'Months without a budget, so their currency is a guess: May.'
		],
		[
			'currencies without a rate',
			(p) => (p.missingCurrencies = ['USD', 'GBP']),
			'Amounts without an exchange rate are not counted: USD, GBP.'
		],
		[
			'holdings without a price',
			(p) => (p.goals[0].unpricedSymbols = ['ABC', 'XYZ']),
			'Summer in Japan: holdings without a price are not counted: ABC, XYZ.'
		],
		[
			'a goal with an amount too large',
			(p) => (p.leftOut = [{ id: 'x', name: 'Moon', reason: 'amount_too_large' }]),
			'Not counted, because an amount is too large: Moon'
		],
		['converted amounts', (p) => (p.approximate = true), '≈ marks amounts converted at ECB rates.']
	])('%s', async (_name, change, sentence) => {
		const p = plan(short);
		change(p);
		const { text, container } = await show(p);
		await expect.element(answer('When you get there')).toBeVisible();
		expect(text()).toContain(sentence);
		expect(container.querySelector('.notes details')).toBeNull();
	});

	test('an entered spending needs no notes about recorded months', async () => {
		const p = realNumber({
			spendingSource: 'entered',
			monthsUsed: ['2026-11'],
			monthsWithoutSpending: ['2026-04'],
			monthsWithoutRate: ['2026-05'],
			monthsWithAmountTooLarge: ['2026-06'],
			monthsWithGuessedCurrency: ['2026-07']
		});
		p.missingCurrencies = ['USD'];
		p.approximate = true;
		const { container } = await show(p);
		expect(words(container.querySelector('.notes')!)).toBe(
			'Amounts without an exchange rate are not counted: USD. ≈ marks amounts converted at ECB rates.'
		);
	});

	test('two goals can have the same name and the same holdings without a price', async () => {
		const p = plan(short);
		for (const goal of p.goals) Object.assign(goal, { name: 'House', unpricedSymbols: ['ABC'] });
		const { container } = await show(p);
		expect([...container.querySelectorAll('.notes li')].map(words)).toEqual([
			'House: holdings without a price are not counted: ABC.',
			'House: holdings without a price are not counted: ABC.'
		]);
	});

	test('more than three: the rest opens on request', async () => {
		const p = realNumber({
			monthsWithoutRate: ['2026-05'],
			monthsWithAmountTooLarge: ['2026-06'],
			monthsWithGuessedCurrency: ['2026-07']
		});
		p.missingCurrencies = ['USD'];
		p.approximate = true;
		await show(p);
		const last = page.getByText('≈ marks amounts converted at ECB rates.');
		await expect.element(last).not.toBeVisible();
		await page.getByText('2 more notes').click();
		await expect.element(last).toBeVisible();
	});
});

describe('the last line', () => {
	const advice = 'General information, not financial advice.';
	const savings = 'This money belongs in savings, because you need it within five years.';

	test('says where the money belongs when every goal is near', async () => {
		const { text } = await show(plan(short));
		expect(text()).toMatch(new RegExp(`${advice} ${savings}$`));
	});

	test.each([
		['a debt has no place', () => plan(debt)],
		['no goals', () => plan(noGoals)],
		['below zero', () => plan(belowZero)],
		['numbers missing', () => plan(numbers)],
		['not set up', () => plan(notSetUpWithGoals)],
		['a goal far away', () => oneGoal({ suggestedPlace: 'invested' })]
	])('only the general part: %s', async (_name, make) => {
		const { text } = await show(make());
		expect(text()).toMatch(new RegExp(`${advice}$`));
	});
});

describe('messages', () => {
	test('a plan that did not load can be tried again', async () => {
		const { text } = await show(null);
		await expect.element(page.getByRole('heading', { level: 1, name: 'Goals' })).toBeVisible();
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
		expect(text()).not.toMatch(/€|\d/);
	});

	test('works without the limit', async () => {
		await render(Page, {
			data: { plan: plan(short), activeGoalLimit: null, isPro: null, notice: '', error: '' },
			form: null
		} as never);
		await expect.element(answer('€180 a month short')).toBeVisible();
	});

	test('what an action did', async () => {
		const done = await show(plan(short), { form: { done: 'The goal is active again.' } });
		await expect.element(page.getByRole('status')).toHaveTextContent('The goal is active again.');
		await done.unmount();
		await show(plan(short), {
			form: { problem: 'Could not change the goal. Try again.' },
			notice: 'Contribution recorded.'
		});
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Could not change the goal. Try again.');
		await expect.element(page.getByText('Contribution recorded.')).not.toBeInTheDocument();
	});

	test('what another endpoint said', async () => {
		const said = await show(plan(short), { notice: 'Contribution recorded.' });
		await expect.element(page.getByRole('status')).toHaveTextContent('Contribution recorded.');
		await said.unmount();
		await show(plan(short), { error: 'Enter a positive contribution.' });
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Enter a positive contribution.');
	});
});

describe('Portuguese', () => {
	const NAMES = new Set(
		[short, debt, mixedCurrencies].flatMap((p) =>
			[...p.goals, ...p.parked].map((goal: { name: string }) => goal.name)
		)
	);
	const texts = (container: Element) => {
		const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
		const found = new Set<string>();
		while (walker.nextNode()) {
			const text = (walker.currentNode.nodeValue ?? '').replace(/\s+/g, ' ').trim();
			if (/\p{L}/u.test(text) && !NAMES.has(text)) found.add(text);
		}
		return found;
	};

	test.each([
		['short', short],
		['spare', spare],
		['belowZero', belowZero],
		['nothing left', { ...belowZero, available: 0 }],
		['a better year', realNumber({ amount: 900 })],
		['another income', realNumber({ monthlyIncome: 3500 })],
		['numbers', numbers],
		['noGoals', noGoals],
		['debt', debt],
		['four months', fourMonths],
		['mixed currencies', mixedCurrencies],
		['not set up, empty', notSetUpEmpty],
		['not set up, with goals', notSetUpWithGoals]
	])('leaves no English in %s', async (_name, fixture) => {
		const english = await show(plan(fixture));
		const before = texts(english.container);
		await english.unmount();
		app.page.data.locale = 'pt-PT';
		const portuguese = await show(plan(fixture));
		const after = texts(portuguese.container);
		expect([...after].filter((text) => before.has(text))).toEqual([]);
		expect(after.size).toBeGreaterThan(3);
	});

	test('reads as drawn', async () => {
		app.page.data.locale = 'pt-PT';
		const { text } = await show(plan(short));
		await expect.element(answer('Faltam 180 € por mês')).toBeVisible();
		expect(text()).toContain(
			'Os seus 2 objetivos precisam de 694 € por mês. Na realidade tem 514 €.'
		);
		expect(text()).toContain('74% coberto');
		expect(text()).toContain('out. 2027');
		expect(text()).toContain('13 meses de atraso');
	});

	test('says what is missing', async () => {
		app.page.data.locale = 'pt-PT';
		const missing = await show(
			realNumber({ monthlyIncome: 3260, monthlySpending: 3380 }, belowZero)
		);
		expect(missing.text()).toContain('Em 12 meses, saíram mais 1440 € do que entraram.');
		await missing.unmount();
		const p = plan(belowZero);
		p.available = 0;
		await show(p);
		await expect.element(answer('Não sobra nada por mês para objetivos')).toBeVisible();
	});

	test('a parked goal waits, in every message', async () => {
		app.page.data.locale = 'pt-PT';
		const parked = await show(plan(short), { form: { done: 'The goal is parked.' } });
		await expect.element(page.getByRole('status')).toHaveTextContent('O objetivo está em espera.');
		await parked.unmount();
		await show(plan(short), {
			form: { problem: 'Free includes two active goals. Park one, or see Pro.' }
		});
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Coloque um em espera ou veja o Pro.');
	});

	test('names months and days in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		const months = await show(plan(fourMonths));
		expect(months.text()).toContain('Com base em 4 meses, agosto a novembro.');
		await months.unmount();
		const income = await show(
			realNumber({
				incomeSource: 'entered',
				incomeConfirmedAt: '2025-12-30T12:00:00Z',
				askIncomeAgain: true
			})
		);
		expect(income.text()).toContain('30 de dezembro de 2025');
	});
});

test.each([390, 1024])('never scrolls sideways at %s px', async (width) => {
	await page.viewport(width, 900);
	const p = plan(debt);
	p.parked = plan(short).parked;
	p.goals[0].name = 'A very long name for a goal that nobody would ever want to read twice';
	await show(p);
	await expect.element(rows().first()).toBeVisible();
	expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
});
