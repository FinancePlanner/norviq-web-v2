import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../layout.css';
import belowZero from '#lib/features/dashboard/goals/__fixtures__/belowZero.json';
import close from '#lib/features/dashboard/goals/__fixtures__/close.json';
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
	MoneyPlanClosedMonth,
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
	answer: (
		result: { type: string; status?: number; data?: object },
		update?: () => Promise<void>
	) => Promise<void>;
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
	{
		form = null,
		...data
	}: { form?: unknown; notice?: string; problem?: string; earning?: string[] | null } = {}
) {
	const screen = await render(Page, {
		data: {
			plan: shown,
			activeGoalLimit: 2,
			isPro: false,
			notice: '',
			problem: '',
			earning: [],
			...data
		},
		form
	} as never);
	// So that a test about something missing does not pass on an empty page.
	const first = shown ? 'section h2' : '[role="alert"]';
	await vi.waitFor(() => expect(screen.container.querySelector(first)).not.toBeNull());
	return { ...screen, text: () => words(screen.container) };
}
const CHANGE_UNSURE = 'Could not check that your change is saved. It is safe to try again.';
const STATUS_UNSURE = 'Could not check that the goal changed. It is safe to try again.';

const words = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();
const answer = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
const link = (name: string) => page.getByRole('link', { name, exact: true });
const button = (name: string | RegExp) =>
	page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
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
		expect(text()).toContain(
			'Your 2 goals need €695 a month. You have €695 for them. €181 of it is extra you add.'
		);
		expect(text()).toContain('100% covered');
	});

	test('spare', async () => {
		const { text } = await show(plan(spare));
		await expect.element(answer('€120 a month to spare')).toBeVisible();
		expect(text()).toContain(
			'Your 2 goals need €694 a month. You have €814 for them. €300 of it is extra you add.'
		);
		expect(text()).toContain('100% covered');
	});

	test('three goals, one goal', async () => {
		const three = await show(plan(debt));
		expect(three.text()).toContain('Your 3 goals need €748 a month.');
		await three.unmount();
		const one = await show(plan(leftOut));
		expect(one.text()).toContain('Your goal needs €417 a month. You really have €514.');
	});

	test('what is really there and the extra are told apart', async () => {
		const p = plan(spare);
		p.goals = p.goals.slice(0, 1);
		const one = await show(p);
		expect(one.text()).toMatch(
			/Your goal needs €\d+ a month\. You have €814 for it\. €300 of it is extra you add\./
		);
		await one.unmount();
		const none = plan(noGoals);
		Object.assign(none, { extraPerMonth: 100, available: none.available! + 100 });
		const added = await show(none);
		expect(added.text()).toContain('€100 of it is extra you add.');
		await added.unmount();
		const below = realNumber({ amount: -100 }, exact);
		Object.assign(below, { extraPerMonth: 795, available: 695 });
		const less = await show(below);
		expect(less.text()).toContain(
			'You have €695 for them. That is the €795 extra you add, less the €100 that goes out above what comes in.'
		);
		await less.unmount();
		app.page.data.locale = 'pt-PT';
		const { text } = await show(plan(exact));
		expect(text()).toContain(
			'Os seus 2 objetivos precisam de 695 € por mês. Tem 695 € para eles. Desse valor, 181 € são o extra que acrescenta.'
		);
	});

	test.each([
		[-119, '€119 a month short of zero'],
		[0, 'Nothing left for goals each month']
	])('an extra that is not enough is counted already: %s', async (available, heading) => {
		const p = realNumber({ amount: available - 181 }, belowZero);
		Object.assign(p, { extraPerMonth: 181, available });
		const { text } = await show(p);
		await expect.element(answer(heading)).toBeVisible();
		expect(text()).toContain('The €181 a month you add is counted in already.');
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
		await expect
			.element(link('Enter them now'))
			.toHaveAttribute('href', '/goals/setup?step=2&from=goals');
		// The timeline stays, without a finish.
		await expect.element(rows().first()).toHaveTextContent('Summer in Japan');
		expect(words(rows().first().element())).toBe(
			'Summer in Japan €5,000 by Dec 2027 €417 a month on its own'
		);
		expect(text()).not.toMatch(/covered|comes from/);
		expect(text()).toContain('What came in, and what went out. Your bank statement has both.');
		expect(text()).not.toContain('12 months');
	});

	test('only the income is missing, next to 12 months in the log', async () => {
		const p = realNumber({ monthlyIncome: null, incomeSource: null, amount: null });
		p.needs = ['income'];
		const { text } = await show(p);
		await expect.element(link('Enter them now')).toBeVisible();
		expect(text()).toContain('What came in over the last 12 months, and what went out.');
	});

	test('below zero', async () => {
		const { text } = await show(plan(belowZero));
		await expect.element(answer('€120 a month short of zero')).toBeVisible();
		expect(text()).toContain(
			'No goal can be funded yet. Freeing up €120 a month gets you to zero.'
		);
		expect(text()).not.toMatch(/more went out|1,440/);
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

	test('below zero over a year', async () => {
		const p = realNumber({ monthlySpending: 3380, amount: -120 });
		p.available = -120;
		const { text } = await show(p);
		await expect.element(answer('€120 a month short of zero')).toBeVisible();
		expect(text()).toContain('Over 12 months, €1,440 more went out than came in.');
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
		expect(text()).not.toMatch(/Freeing up|more went out|short of zero|−€0/);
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
		p.realNumber.amount = 514.6;
		const { text } = await show(p);
		expect(text()).toContain('Your goal needs €695 a month. You really have €515.');
		expect(words(rows().first().element())).toContain('€695 a month on its own');
	});

	test('one debt needs the same in its row as in the answer', async () => {
		const p = plan(debt);
		p.goals = [p.goals[1]];
		p.goals[0].monthlyNeed = p.goals[0].debt!.newMoney = 160.3;
		Object.assign(p, { available: 100.6, need: 160.3, difference: -59.7, coveragePercent: 62 });
		p.realNumber.amount = 100.6;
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

	describe('goals that get a fixed amount come first', () => {
		const kinds = ({ goals }: MoneyPlan, ...many: Partial<MoneyPlanGoal>[]) =>
			many.map((row, i) => ({ ...goals[0], id: `g${i}`, name: `Goal ${i}`, ...row }));
		const [saved, invested, owed] = (['savings', 'invest', 'debt'] as const).map((kind) => ({
			kind
		}));
		const legend = () => words(document.querySelector('.legend')!);

		test.each<[string, Partial<MoneyPlanGoal>[], string[] | null, string, string]>([
			[
				'a debt and two savings goals',
				[saved, owed, saved],
				[],
				'Debts get their amount first. The rest goes to the other goals, the one with the nearest date first.',
				'Debts get their amount first. The other goals share the rest, and the one with the nearest date takes longer.'
			],
			[
				'a savings goal beside an invested one with a nearer date',
				[invested, saved],
				[],
				'Invested goals get their amount first. The rest goes to the other goal.',
				'Invested goals get their amount first. The rest goes to the other goal.'
			],
			[
				'no goal that waits',
				[owed, invested],
				[],
				'Debts and invested goals get their amount first. When there is not enough, the one with the nearest date comes first.',
				'Debts and invested goals get their amount first. When there is not enough, the one with the nearest date comes first.'
			],
			[
				'every kind',
				[saved, owed, invested, saved, saved],
				['g0'],
				'Debts, invested goals and savings with interest get their amount first. The rest goes to the other goals, the one with the nearest date first.',
				'Debts, invested goals and savings with interest get their amount first. The other goals share the rest, and the one with the nearest date takes longer.'
			],
			['unknown interest', [saved, owed], null, '', ''],
			['one goal', [owed], [], '', ''],
			['one goal that is not done', [owed, { ...owed, complete: true }], [], '', '']
		])('%s', async (_, goals, earning, nearest, side) => {
			for (const [fundingOrder, expected] of [
				['nearest_first', nearest],
				['side_by_side', side]
			] as const) {
				const p = plan(short);
				Object.assign(p, { fundingOrder, goals: kinds(p, ...goals) });
				const screen = await show(p, { earning });
				expect(legend()).toBe(`${expected} The gold line is the date you set.`.trim());
				await screen.unmount();
			}
		});

		test.each([
			[[saved, saved], ['g0'], 'Savings with interest get their amount first.'],
			[[saved, owed], ['g0'], 'Debts and savings with interest get their amount first.'],
			[
				[saved, invested],
				['g0'],
				'Invested goals and savings with interest get their amount first.'
			]
		])('names only the kinds that are there', async (goals, earning, expected) => {
			const p = plan(short);
			p.goals = kinds(p, ...goals);
			await show(p, { earning });
			expect(legend()).toContain(expected);
		});

		test('in Portuguese', async () => {
			app.page.data.locale = 'pt-PT';
			const p = plan(short);
			p.goals = kinds(p, saved, owed, invested, saved, saved);
			await show(p, { earning: ['g0'] });
			expect(legend()).toContain(
				'As dívidas, os objetivos investidos e as poupanças com juros recebem primeiro o seu montante. O resto vai para os outros objetivos, primeiro para o que tem a data mais próxima.'
			);
		});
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

describe('the spreadsheet', () => {
	const menu = () => page.getByText('Get it in Excel', { exact: true });
	const openMenu = async () => {
		await menu().click();
		await expect.element(link('Download')).toBeVisible();
	};

	test('is there when the plan has a goal', async () => {
		await show(plan(short));
		await expect.element(menu()).toBeVisible();
		await expect.element(link('New goal')).toBeVisible();
	});

	test.each([
		['no goals', noGoals],
		['a plan that is not set up', notSetUpWithGoals]
	])('is not there with %s', async (_name, fixture) => {
		await show(plan(fixture));
		await expect.element(menu()).not.toBeInTheDocument();
	});

	test('can be downloaded, or sent without JavaScript', async () => {
		await show(plan(short));
		await expect.element(button('Email it to me')).not.toBeInTheDocument();
		await openMenu();
		await expect.element(link('Download')).toHaveAttribute('href', '/goals/workbook.xlsx');
		await expect.element(link('Download')).toHaveAttribute('data-sveltekit-reload');
		await button('Email it to me').click();
		expect(posted).toEqual({ action: '?/emailWorkbook', fields: [] });
	});

	test('the menu closes with Escape and with a click beside it', async () => {
		await show(plan(short));
		await openMenu();
		await userEvent.keyboard('{Escape}');
		await expect.element(link('Download')).not.toBeInTheDocument();
		await expect.element(menu()).toHaveFocus();
		await openMenu();
		await page.getByRole('heading', { level: 1 }).click();
		await expect.element(link('Download')).not.toBeInTheDocument();
	});

	test('fits on a phone', async () => {
		await page.viewport(320, 700);
		await show(plan(short));
		await openMenu();
		const { left, right } = document.querySelector('details .panel')!.getBoundingClientRect();
		expect(left).toBeGreaterThanOrEqual(0);
		expect(right).toBeLessThanOrEqual(320);
	});

	test('a file that could not be had is said at the top', async () => {
		const problem = 'Could not get the file. Try again in a minute.';
		await show(plan(short), { problem });
		await expect.element(page.getByRole('alert')).toHaveTextContent(problem);
	});

	describe('when it is sent', () => {
		sending();

		test('two quick presses send one request, and the menu closes after it', async () => {
			const screen = await show(plan(short));
			await openMenu();
			await button('Email it to me').click();
			await expect.element(button('Sending…')).toHaveAttribute('aria-disabled', 'true');
			pressAgain('Sending…');
			expect(sent).toHaveLength(1);
			await settle(screen, 0, { type: 'success', data: { done: 'Sent to your email address.' } });
			await expect.element(link('Download')).not.toBeInTheDocument();
			await expect
				.element(page.getByText('Sent to your email address.', { exact: true }))
				.toBeVisible();
			await expect.element(menu()).toHaveFocus();
		});

		test('a refusal is said beside the button', async () => {
			const problem = 'Confirm your email address first, then try again.';
			const screen = await show(plan(short));
			await openMenu();
			await button('Email it to me').click();
			await settle(screen, 0, { type: 'failure', status: 409, data: { problem } });
			await expect.element(page.getByRole('alert')).toHaveTextContent(problem);
			expect(page.getByRole('alert').elements()).toHaveLength(1);
			await expect.element(button('Email it to me')).toBeVisible();
		});

		test('a refusal opens a menu that was closed while it was sent', async () => {
			const problem = 'Confirm your email address first, then try again.';
			const screen = await show(plan(short));
			await openMenu();
			await button('Email it to me').click();
			await userEvent.keyboard('{Escape}');
			await expect.element(link('Download')).not.toBeInTheDocument();
			await settle(screen, 0, { type: 'failure', status: 409, data: { problem } });
			await expect.element(page.getByRole('alert')).toBeVisible();
			await expect.element(page.getByRole('alert')).toHaveTextContent(problem);
		});

		test('no answer opens it too', async () => {
			await show(plan(short));
			await openMenu();
			await button('Email it to me').click();
			await userEvent.keyboard('{Escape}');
			await expect.element(link('Download')).not.toBeInTheDocument();
			await sent[0].answer({ type: 'error', error: new Error('offline') } as never);
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent('Could not check that the file is sent.');
			await expect.element(page.getByRole('alert')).toBeVisible();
		});

		test('what the address says does not come back with a later answer', async () => {
			const old = 'Could not get the file. Try again in a minute.';
			const data = { problem: 'Confirm your email address first, then try again.' };
			const screen = await show(plan(short), { problem: old });
			await openMenu();
			await button('Email it to me').click();
			await settle(screen, 0, { type: 'failure', status: 409, data });
			expect(page.getByText(old).elements()).toHaveLength(0);
			await button('Email it to me').click();
			// SvelteKit takes the last answer away before it gives the next one.
			await screen.rerender({ form: null } as never);
			expect(page.getByText(old).elements()).toHaveLength(0);
		});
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

	describe('when one is made active', () => {
		sending();
		const PRESS = 'Make active: Electric car';
		const list = page.getByRole('list', { name: 'Parked' });
		async function activate() {
			const screen = await show(plan(short));
			await button(PRESS).click();
			pressAgain(PRESS);
			pressAgain('Make active: Piano');
			expect(sent).toHaveLength(1);
			return screen;
		}
		/** The car is active. */
		const next = () => {
			const p = plan(short);
			const [car] = p.parked.splice(1, 1);
			p.goals.push({ ...p.goals[1], id: car.id, name: car.name });
			return p;
		};

		test('it has the focus among the others', async () => {
			const screen = await activate();
			const data = { done: 'The goal is active again.' };
			await settle(screen, 0, { type: 'success', data }, next());
			await expect.element(page.getByRole('status')).toHaveTextContent(data.done);
			await expect.element(link('Electric car')).toHaveFocus();
		});

		test('no connection stays on the page, beside the goal', async () => {
			await activate();
			const top = () => button('Make active: Piano').element().getBoundingClientRect().top;
			const before = top();
			const update = vi.fn<() => Promise<void>>();
			await sent[0].answer({ type: 'error' }, update);
			// It would show the error page.
			expect(update).not.toHaveBeenCalled();
			await expect
				.element(list.getByRole('listitem').nth(1).getByRole('alert'))
				.toHaveTextContent(STATUS_UNSURE);
			// The goal beside it stays where it is.
			expect(top()).toBe(before);
			await expect.element(button(PRESS)).toHaveFocus();
			await button(PRESS).click();
			expect(sent).toHaveLength(2);
		});

		test('a refusal is said once, a lost answer that was saved not at all', async () => {
			const screen = await activate();
			const problem = 'Free includes 2 active goals. Park one, or see Pro.';
			await settle(screen, 0, { type: 'failure', data: { problem } });
			await expect.element(page.getByRole('alert')).toHaveTextContent(problem);
			await button(PRESS).click();
			const data = { problem: STATUS_UNSURE, reload: true };
			await settle(screen, 1, { type: 'failure', status: 502, data }, next());
			await expect.element(link('Electric car')).toBeVisible();
			await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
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

	const YEARLY = /12 months|year|on average|Over \d/i;
	test.each([0, 4, 12])('entered with %i months in the log is a month', async (used) => {
		const p = realNumber({
			spendingSource: 'entered',
			yearlyCostsNotInSpending: used === 0 ? null : 0
		});
		p.realNumber.monthsUsed.length = used;
		p.typicalMonth = null;
		await show(p);
		await expect
			.element(page.getByRole('heading', { name: 'A month, as you entered it' }))
			.toBeVisible();
		expect(figure('Money in, after tax')).toEqual(['€3,260']);
		expect(figure('What you spend')).toEqual(['€2,746']);
		expect(figure('What you spent')).toEqual([]);
		expect(figure('Left over')).toEqual(['€514']);
		const section = page.getByRole('region', { name: 'Where your €514 comes from' });
		expect(words(section.element())).not.toMatch(YEARLY);
		expect(words(section.element())).toContain('You guessed €700. The real number is €186 lower.');
	});

	test('one recorded month has no average', async () => {
		await show(realNumber({ monthsUsed: ['2026-11'] }));
		await expect.element(page.getByRole('heading', { name: 'Over 1 month' })).toBeVisible();
		expect(figure('What you spent')).toEqual(['€2,746']);
		expect(figure('Left over')).toEqual(['€514']);
		expect(figure('A month, on average')).toEqual([]);
	});

	test('what is left of a converted month carries ≈', async () => {
		const p = realNumber({ spendingSource: 'entered' });
		p.approximate = true;
		await show(p);
		await expect.element(answer('Where your ≈ €514 comes from')).toBeVisible();
		expect(figure('Left over')).toEqual(['≈ €514']);
		expect(figure('What you spend')).toEqual(['€2,746']);
	});

	test('four months are four months', async () => {
		await show(realNumber({ yearlyCostsNotInSpending: 100, amount: 414 }, fourMonths));
		await expect.element(page.getByRole('heading', { name: 'Over 4 months' })).toBeVisible();
		expect(figure('Money in, after tax')).toEqual(['€13,040']);
		expect(figure('Yearly costs not in your spending')).toEqual(['€400']);
		expect(figure('Left over')).toEqual(['€1,656']);
		expect(figure('A month, on average')).toEqual(['€414']);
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
		await expect.element(link('Change')).toHaveAttribute('href', '/goals/setup?step=2&from=goals');
		await page.getByRole('button', { name: "Yes, it's right" }).click();
		expect(posted).toEqual({
			action: '?/confirmIncome',
			fields: [
				['currency', 'EUR'],
				['monthlyIncome', '3260']
			]
		});
	});

	describe('when it is confirmed', () => {
		sending();
		const YES = "Yes, it's right";
		const from = page.getByRole('region', { name: 'Where your €514 comes from' });
		async function confirm() {
			const screen = await show(plan(short));
			await button(YES).click();
			pressAgain(YES);
			expect(sent).toHaveLength(1);
			return screen;
		}
		const next = () => realNumber({ incomeSource: 'entered', askIncomeAgain: false });

		test('the question goes, and the focus stays with the numbers', async () => {
			const screen = await confirm();
			const data = { done: 'Your income is confirmed.' };
			await settle(screen, 0, { type: 'success', data }, next());
			await expect.element(button(YES)).not.toBeInTheDocument();
			await expect.element(page.getByRole('status')).toHaveTextContent(data.done);
			await expect
				.element(from.getByRole('heading', { level: 3, name: 'Last 12 months' }))
				.toHaveFocus();
		});

		test('no connection stays on the page', async () => {
			const screen = await confirm();
			const update = vi.fn<() => Promise<void>>();
			await sent[0].answer({ type: 'error' }, update);
			// It would show the error page.
			expect(update).not.toHaveBeenCalled();
			await expect.element(from.getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
			await expect.element(button(YES)).toHaveFocus();
			await button(YES).click();
			const data = { problem: CHANGE_UNSURE, reload: true };
			await settle(screen, 1, { type: 'failure', status: 502, data }, plan(short));
			expect(page.getByRole('alert').elements()).toHaveLength(1);
			await button(YES).click();
			await settle(screen, 2, { type: 'failure', status: 502, data }, next());
			await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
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
		expect(figure('Left over')).toEqual(['−€120']);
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

	test.each([764, 900, 0.3, -20])(
		'a log of 4 months says nothing about a year: %s left',
		async (amount) => {
			const p = realNumber({ amount }, fourMonths);
			if (amount < 764) p.typicalMonth!.fun = 1564;
			const { text } = await show(p);
			await expect
				.element(page.getByRole('heading', { name: 'A typical month: Take-home €3,260' }))
				.toBeVisible();
			expect(text()).not.toMatch(/matches the year|Over the year/);
		}
	);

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

	test.each([
		[764, 'A normal month matches what you entered.'],
		[900, 'With what you entered you keep more: €900 a month.'],
		[-20, 'With what you entered you are €20 a month short.'],
		[0.3, 'With what you entered you break even.']
	])('next to entered spending there is no year: %s left', async (amount, says) => {
		const p = realNumber({ amount, spendingSource: 'entered' });
		if (amount < 764) p.typicalMonth!.fun = 1564;
		await show(p);
		const section = page.getByRole('region', { name: /^Where your/ });
		await expect.element(section).toBeVisible();
		expect(words(section.element())).toContain(says);
		expect(words(section.element())).not.toMatch(/year|on average/i);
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
	const says = (name: string) => dial(name).element().getAttribute('aria-valuetext');
	const tries = () => page.getByRole('region', { name: 'Try a change' });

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
			const screen = await saving();
			await settle(screen, 0, { type: 'failure', data: { problem: 'x' } });
			await expect.element(dial(MONEY)).toBeEnabled();
			await expect.element(button('Undo changes')).toBeEnabled();
			await expect.element(button('Save changes')).not.toHaveAttribute('aria-disabled', 'true');
			await expect.element(button('Save changes')).toHaveFocus();
			expect(says(MONEY)).toBe('€614');
		});

		test('the saved plan gives the focus to the first dial', async () => {
			const screen = await saving();
			await settle(screen, 0, { type: 'success', data: { done: 'x' } }, covered());
			await expect.element(button('Save changes')).not.toBeInTheDocument();
			await expect.element(dial(MONEY)).toBeEnabled();
			await expect.element(dial(MONEY)).toHaveFocus();
			await expect.element(dial(MONEY)).toHaveValue('181');
		});

		test('a saved try ends also when the plan does not load after it', async () => {
			const screen = await saving();
			await settle(screen, 0, { type: 'success', data: { done: 'x' } }, null);
			await expect.element(oldFigures()).toBeVisible();
			await expect.element(button('Save changes')).not.toBeInTheDocument();
			await expect.element(page.getByText('Nothing is saved yet.')).not.toBeInTheDocument();
			await expect.element(dial(MONEY)).toHaveFocus();
			expect(says(MONEY)).toBe('€514');
		});

		test('no connection: what was tried stays, and the page too', async () => {
			await saving();
			const update = vi.fn<() => Promise<void>>();
			await sent[0].answer({ type: 'error' }, update);
			// It would show the error page.
			expect(update).not.toHaveBeenCalled();
			await expect.element(tries().getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
			expect(words(tries().element())).not.toContain('Nothing is saved yet.');
			expect(says(MONEY)).toBe('€614');
			await expect.element(dial(MONEY)).toBeEnabled();
			await expect.element(button('Save changes')).toHaveFocus();
			await button('Save changes').click();
			await expect.element(tries().getByRole('alert')).not.toBeInTheDocument();
			expect(sent[1].fields).toEqual(sent[0].fields);
			await sent[1].answer({ type: 'error' }, update);
			await expect.element(tries().getByRole('alert')).toBeVisible();
			await move(MONEY, 90);
			await expect.element(tries().getByRole('alert')).not.toBeInTheDocument();
		});

		const LOOK = 'Something went wrong. Load the page again to see what was saved.';
		test.each(['Undo changes', 'the saved value'])(
			'no connection: a try that may be saved is never called unsaved, back with %s',
			async (back) => {
				await saving();
				await sent[0].answer({ type: 'error' });
				await move(MONEY, 90);
				expect(words(tries().element())).not.toContain('Nothing is saved yet.');
				await expect.element(tries().getByRole('alert')).not.toBeInTheDocument();
				if (back === 'Undo changes') await button(back).click();
				else await move(MONEY, 0);
				await expect.element(button('Save changes')).not.toBeInTheDocument();
				await expect.element(tries().getByRole('alert')).toHaveTextContent(LOOK);
			}
		);

		test('no connection, then the plan loads: a new try is not saved yet', async () => {
			const screen = await saving();
			await sent[0].answer({ type: 'error' });
			await screen.rerender({ data: { plan: plan(short), notice: '', earning: [] } } as never);
			await move(MONEY, 90);
			expect(words(tries().element())).toContain('Nothing is saved yet.');
			await button('Undo changes').click();
			await expect.element(tries().getByRole('alert')).not.toBeInTheDocument();
		});

		describe('without an answer', () => {
			const lost = (problem = CHANGE_UNSURE) =>
				({ type: 'failure', status: 502, data: { problem, reload: true } }) as const;

			test('it is not saved in the new plan: the try goes on', async () => {
				const screen = await saving();
				await settle(screen, 0, lost(), plan(short));
				await expect.element(page.getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
				expect(tries().getByRole('alert').elements()).toHaveLength(1);
				expect(says(MONEY)).toBe('€614');
				await expect.element(button('Save changes')).toHaveFocus();
				await waited();
				expect(asked.at(-1)!.input).toEqual(asked[0].input);
				await button('Save changes').click();
				expect(sent[1].fields).toEqual(sent[0].fields);
			});

			test('the plan does not load: the try goes on', async () => {
				const screen = await saving();
				await settle(screen, 0, lost(), null);
				await expect.element(tries().getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
				await expect.element(oldFigures()).toBeVisible();
				expect(says(MONEY)).toBe('€614');
			});

			test('it is saved in the new plan: says so', async () => {
				const screen = await saving();
				const next = plan(short);
				Object.assign(next, { extraPerMonth: 100, available: next.available! + 100 });
				await settle(screen, 0, lost(), next);
				await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
				expect(words(tries().element())).toContain('Your changes are saved.');
				await expect.element(button('Save changes')).not.toBeInTheDocument();
				await expect.element(dial(MONEY)).toHaveFocus();
				await move(MONEY, 110);
				expect(words(tries().element())).not.toContain('Your changes are saved.');
			});

			test('only the goal is saved: the money is still to be saved', async () => {
				const screen = await open(plan(short));
				await move(MONEY, 100);
				await move('New kitchen: Price', 15000);
				await button('Save changes').click();
				const half =
					'The goal is saved. Could not check that the monthly amount is too. It is safe to try again.';
				const next = plan(short);
				next.goals[1].targetAmount = 15000;
				await settle(screen, 0, lost(half), next);
				await expect.element(tries().getByRole('alert')).toHaveTextContent(half);
				await button('Save changes').click();
				expect(sent[1].fields).toEqual([
					['currency', 'EUR'],
					['extraPerMonth', '100']
				]);
			});

			test('the goal is gone: its price is not tried on another one', async () => {
				const screen = await open(plan(short));
				await move('New kitchen: Price', 15000);
				await button('Save changes').click();
				const next = plan(short);
				next.goals.pop();
				await settle(screen, 0, lost(), next);
				await expect.element(tries().getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
				await expect.element(button('Save changes')).not.toBeInTheDocument();
				expect(says('Summer in Japan: Price')).toBe('€5,000');
			});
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
			['startedIn', 'EUR'],
			['targetDate', '2031-01-31']
		]);
		await move('New kitchen: Price', 15_000);
		await button('Save changes').click();
		expect(posted?.fields).toEqual([
			['currency', 'EUR'],
			['goalId', KITCHEN],
			['startedIn', 'EUR'],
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
		await rerender({ data: { plan: saved, notice: '', earning: [] } } as never);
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

	test('the longest line about the order leaves room for the one under the switch', async () => {
		app.page.data.locale = 'pt-PT';
		const p = plan(short);
		const kinds = ['savings', 'debt', 'invest', 'savings', 'savings'] as const;
		p.goals = kinds.map((kind, i) => ({ ...p.goals[0], id: `g${i}`, kind }));
		await open(p, { earning: ['g0'] });
		await move('Dinheiro para objetivos por mês', 10);
		const hint = page.getByText('Guarde ou anule primeiro a sua alteração.').element();
		const range = document.createRange();
		range.selectNodeContents(document.querySelector('.legend')!);
		const right = Math.max(...[...range.getClientRects()].map((part) => part.right));
		expect(right).toBeLessThan(hint.getBoundingClientRect().left);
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
	/** Sends the other order. */
	async function change() {
		const screen = await show(plan(short), { notice: 'The goal is saved.' });
		await order('Side by side').click();
		pressAgain('Side by side');
		expect(sent).toHaveLength(1);
		await expect.element(order('Side by side')).toHaveAttribute('aria-disabled', 'true');
		return screen;
	}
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

	describe('when it is sent', () => {
		sending();
		const goals = page.getByRole('region', { name: 'When you get there' });

		test('keeps the focus, and the page says that it is saved', async () => {
			const screen = await change();
			const data = { done: 'The order is saved.' };
			await settle(screen, 0, { type: 'success', data }, plan(sideBySide));
			await expect.element(page.getByRole('status')).toHaveTextContent(data.done);
			await expect.element(order('Side by side')).toHaveFocus();
		});

		test('no connection stays on the page', async () => {
			await change();
			const left = () => order('Side by side').element().getBoundingClientRect().left;
			const before = left();
			const update = vi.fn<() => Promise<void>>();
			await sent[0].answer({ type: 'error' }, update);
			// It would show the error page.
			expect(update).not.toHaveBeenCalled();
			await expect.element(goals.getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
			await expect.element(order('Side by side')).toHaveFocus();
			// The sentence is longer than the switch is wide.
			expect(left()).toBe(before);
			// What was said before is over.
			await expect.element(page.getByRole('status')).toHaveTextContent('');
			await order('Side by side').click();
			expect(sent).toHaveLength(2);
			await expect.element(goals.getByRole('alert')).not.toBeInTheDocument();
		});

		test('a refusal is said once, beside it', async () => {
			const screen = await change();
			await settle(screen, 0, { type: 'failure', data: { problem: CHANGE_UNSURE } }, plan(short));
			await expect.element(goals.getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
			await expect.element(page.getByRole('alert')).toBeVisible();
		});

		test('a lost answer that was saved needs no words', async () => {
			const screen = await change();
			const data = { problem: CHANGE_UNSURE, reload: true };
			await settle(screen, 0, { type: 'failure', status: 502, data }, plan(sideBySide));
			await expect.element(order('Side by side')).toHaveAttribute('aria-pressed', 'true');
			await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		});
	});

	test('needs two goals that are not done', async () => {
		const p = plan(short);
		p.goals[0].complete = true;
		await show(p);
		await expect.element(answer('When you get there')).toBeVisible();
		await expect.element(order('Side by side')).not.toBeInTheDocument();
	});
});

/** Forms are sent with the mock of enhance, not only captured. */
function sending() {
	beforeEach(() => {
		sent.length = 0;
		document.removeEventListener('submit', capture, true);
	});
}

/** A click that does not wait until the button can be used. */
const pressAgain = (name: string) => (button(name).element() as HTMLElement).click();

/** The money date and the yearly costs. */
const lastTwo = (container: Element) => {
	const sections = [...container.querySelectorAll('section')];
	return sections.slice(-2);
};

type Screen = Awaited<ReturnType<typeof show>>;
/** Answers a sent form as SvelteKit does: the plan, then the answer, then no focus. */
async function settle(
	screen: Screen,
	at: number,
	result: { type: 'success' | 'failure'; status?: number; data: object },
	next?: MoneyPlan | null
) {
	await sent[at].answer(result, async () => {
		if (next !== undefined)
			await screen.rerender({ data: { plan: next, notice: '', earning: [] } } as never);
		await screen.rerender({ form: result.data } as never);
		if (result.type === 'success') (document.activeElement as HTMLElement | null)?.blur();
	});
	await tick();
}

/** Said above a plan that is not the newest one. */
const oldFigures = () =>
	page.getByText('The new figures could not be loaded, so these are from before.');

describe('the money date', () => {
	/** January is open and has begun. */
	const january = (fixture: unknown = short, now = '2027-01-15T12:00:00Z') => {
		const p = plan(fixture);
		p.calculatedAt = now;
		return p;
	};
	const amountField = () =>
		page.getByRole('spinbutton', { name: 'Put aside for your goals, in EUR' });
	const section = () => page.getByRole('region', { name: 'Money date' });
	const said = () => words(section().element());
	const box = (name: string) => page.getByRole('checkbox', { name, exact: true });
	const TRANSFERS = 'The transfers to your goals went out';
	const NORMAL = 'Spending was close to a normal month';
	const NEXT = 'You know which yearly costs come next';

	const closed = (change: Partial<MoneyPlanClosedMonth> = {}): MoneyPlanClosedMonth => ({
		...(structuredClone(close) as unknown as MoneyPlanClosedMonth),
		...change
	});
	const card = { id: 'card-id', name: 'Credit card', balance: 2180.1234, currency: 'EUR' };
	const success = (month = closed(), debts: object[] = []) =>
		({ type: 'success', data: { done: 'The month is closed.', closed: month, debts } }) as const;
	const failure = (problem: string, reload?: true) =>
		({ type: 'failure', data: { problem, reload } }) as const;

	describe('before it is sent', () => {
		test('waits for the first day of the month', async () => {
			await show(plan(short));
			await expect.element(section()).toBeVisible();
			expect(said()).toContain('Once a month, about five minutes.');
			await expect.element(page.getByRole('heading', { name: 'Close January' })).toBeVisible();
			await expect.element(button('Log €514')).toBeDisabled();
			await expect.element(button('Log €514')).toHaveAccessibleDescription('Opens on 1 January');
		});

		test('is open from the first day on', async () => {
			await show(january(short, '2027-01-01T00:00:00Z'));
			await expect.element(button('Log €514')).toBeEnabled();
			expect(said()).not.toMatch(/Opens on|is open until/);
		});

		test('says how long last month stays open', async () => {
			await show(january(short, '2027-02-03T12:00:00Z'));
			await expect.element(button('Log €514')).toBeEnabled();
			expect(said()).toContain('January is open until 7 February.');
		});

		test('sends the month, the boxes and the amount', async () => {
			await show(january());
			for (const name of [TRANSFERS, NORMAL, NEXT])
				await expect.element(box(name)).not.toBeChecked();
			await button('Log €514').click();
			expect(posted).toEqual({
				action: '?/closeMonth',
				fields: [
					['month', '2027-01'],
					['currency', 'EUR'],
					['amount', '514']
				]
			});
			for (const name of [TRANSFERS, NORMAL, NEXT]) await box(name).click();
			await button('Log €514').click();
			expect(posted?.fields).toEqual([
				['month', '2027-01'],
				['currency', 'EUR'],
				['transfersDone', 'on'],
				['spendingNormal', 'on'],
				['yearlyCostsKnown', 'on'],
				['amount', '514']
			]);
		});

		test('says what each box is about', async () => {
			await show(january());
			await expect.element(box(TRANSFERS)).toHaveAccessibleDescription('€514 a month');
			await expect.element(box(NORMAL)).toHaveAccessibleDescription('Normal is €2,496');
			await expect.element(box(NEXT)).toHaveAccessibleDescription('Car insurance in March, €620');
			for (const checkbox of page.getByRole('checkbox').all())
				await expect.element(checkbox).not.toBeRequired();
		});

		test('no amount for the transfers when the goals take less than there is', async () => {
			const p = january();
			p.goals[0].thisMonth = 100;
			await show(p);
			await expect.element(button('Log €100')).toBeVisible();
			await expect.element(box(TRANSFERS)).toHaveAccessibleDescription('');
		});

		test('no typical month, no question about it', async () => {
			const p = january();
			p.typicalMonth = null;
			await show(p);
			await expect.element(box(TRANSFERS)).toBeVisible();
			await expect.element(box(NORMAL)).not.toBeInTheDocument();
		});

		test('without yearly costs the third box speaks in general', async () => {
			await show(january(debt));
			await expect
				.element(box(NEXT))
				.toHaveAccessibleDescription("Costs that don't come every month, such as insurance.");
		});

		test('a cost of this month is next while last month is still open', async () => {
			const p = january(short, '2027-03-03T12:00:00Z');
			Object.assign(p, { openMonth: '2027-02', openUntil: '2027-03-07' });
			await show(p);
			await expect.element(box(NEXT)).toHaveAccessibleDescription('Car insurance in March, €620');
		});

		test('money that is logged already', async () => {
			const p = january();
			p.goals[0].loggedThisMonth = 300;
			await show(p);
			await expect.element(amountField()).toHaveValue(214);
			await expect.element(button('Log €214')).toBeEnabled();
			await expect
				.element(amountField())
				.toHaveAccessibleDescription('€300 is logged already. This comes on top.');
		});

		test('nothing logged, no sentence about it', async () => {
			await show(january());
			await expect.element(amountField()).toHaveValue(514);
			expect(said()).not.toContain('logged already');
		});

		test.each([
			['300', 'Log €300'],
			['300.5', 'Log €300.50'],
			['0', 'Close the month']
		])('the button follows the amount: %s', async (typed, name) => {
			await show(january());
			await amountField().fill(typed);
			await expect.element(button(name)).toBeEnabled();
			await button(name).click();
			expect(posted?.fields).toContainEqual(['amount', typed]);
		});

		test.each([
			['', 'Enter the amount you put aside.'],
			['-5', 'Enter 0 or more, with at most two decimals.'],
			['1.005', 'Enter 0 or more, with at most two decimals.']
		])('no amount, no button: %j', async (typed, reason) => {
			await show(january());
			await amountField().fill(typed);
			await expect.element(button('Close the month')).toBeDisabled();
			await expect.element(button('Close the month')).toHaveAccessibleDescription(reason);
			await expect.element(section().getByText(reason)).toBeVisible();
		});

		test('an unknown amount is empty, not 0', async () => {
			await show(january(numbers));
			await expect.element(amountField()).toHaveValue(null);
			await expect.element(button('Close the month')).toBeDisabled();
			expect(said()).toContain('Enter the amount you put aside.');
			expect(said()).not.toContain('€0');
		});

		test('cents of the plan stay', async () => {
			await show(january(exact));
			await expect.element(amountField()).toHaveValue(694.5);
			await expect.element(button('Log €694.50')).toBeEnabled();
		});

		test('an amount that was not touched follows the plan, a typed one stays', async () => {
			const screen = await show(january());
			const next = january();
			next.goals[0].thisMonth = 400;
			await screen.rerender({ data: { plan: next, notice: '', earning: [] } } as never);
			await expect.element(amountField()).toHaveValue(400);
			await amountField().fill('250');
			await screen.rerender({
				data: { plan: january(), notice: '', earning: [] }
			} as never);
			await expect.element(button('Log €250')).toBeVisible();
			await expect.element(amountField()).toHaveValue(250);
		});

		test('never speaks of one goal or of two', async () => {
			for (const count of [1, 2, 5]) {
				const p = january();
				const one = p.goals[0];
				p.goals = Array.from({ length: count }, (_, i) => ({
					...one,
					id: `goal ${i}`,
					thisMonth: i === 0 ? 514 : 0
				}));
				const screen = await show(p);
				await expect.element(button('Log €514')).toBeVisible();
				expect(said()).not.toMatch(/both|two|Japan/i);
				await screen.unmount();
			}
		});

		test.each([
			['belowZero', belowZero],
			['numbers', numbers],
			['exact', exact],
			['spare', spare],
			['debt', debt]
		])('is there: %s', async (_name, fixture) => {
			await show(plan(fixture));
			await expect.element(section()).toBeVisible();
		});

		test.each([
			['not set up', () => plan(notSetUpWithGoals)],
			['no goals', () => plan(noGoals)],
			['only finished goals', () => oneGoal({ complete: true })]
		])('is not there: %s', async (_name, make) => {
			await show(make());
			await expect.element(section()).not.toBeInTheDocument();
		});

		test('stands at the end, beside the yearly costs', async () => {
			const { container } = await show(plan(short));
			expect([...container.querySelectorAll('section h2')].map(words)).toEqual([
				'€180 a month short',
				'When you get there',
				'Try a change',
				'Where your €514 comes from',
				'Money date',
				'Costs that come once a year'
			]);
		});
	});

	/** January closed with €514, and the plan of the answer loaded. */
	async function close514(result = success(), next: MoneyPlan = result.data.closed.plan) {
		const screen = await show(january());
		await button('Log €514').click();
		await settle(screen, 0, result, next);
		await expect.element(page.getByRole('heading', { name: 'January is closed' })).toBeVisible();
		return screen;
	}

	describe('when it is sent', () => {
		sending();

		test('two quick presses send one request', async () => {
			await show(january());
			await button('Log €514').click();
			pressAgain('Log €514');
			await amountField().click();
			await userEvent.keyboard('{Enter}');
			expect(sent).toHaveLength(1);
			await expect.element(button('Log €514')).toHaveAttribute('aria-disabled', 'true');
		});

		test('says what went where, and when the next one is', async () => {
			await close514();
			expect(said()).toBe(
				'Money date Once a month, about five minutes. Next one: 1 February. January is closed Summer in Japan €514'
			);
			await expect.element(page.getByRole('heading', { name: 'January is closed' })).toHaveFocus();
			await expect.element(button(/^Log/)).not.toBeInTheDocument();
			// Said here, so not at the top as well.
			await expect.element(page.getByRole('status')).toHaveTextContent('');
		});

		test('each goal in its own currency, a goal that is gone, and what is left over', async () => {
			const month = closed({ unallocated: 20 });
			month.logged = [
				{ goalId: month.plan.goals[0].id, amount: 300, currency: 'EUR' },
				{ goalId: month.plan.goals[1].id, amount: 215.46, currency: 'USD' },
				{ goalId: 'gone', amount: 10, currency: 'EUR' }
			];
			await close514(success(month));
			expect([...section().element().querySelectorAll('.logged li')].map(words)).toEqual([
				'Summer in Japan €300',
				'New kitchen $215.46',
				'A goal no longer in your plan €10'
			]);
			expect(said()).toContain('€20 is left over. No goal needed it.');
		});

		test('nothing put aside', async () => {
			await close514(success(closed({ logged: [] })));
			expect(said()).toContain('January is closed No money was logged.');
			expect(said()).not.toContain('left over');
		});

		test('the result stays when the plan loads again', async () => {
			const screen = await close514();
			const later = closed().plan;
			later.goals = [later.goals[1]];
			await screen.rerender({
				data: { plan: later, notice: '', earning: [] },
				form: { done: 'The order is saved.' }
			} as never);
			await expect.element(page.getByRole('status')).toHaveTextContent('The order is saved.');
			expect(said()).toContain('January is closed Summer in Japan €514');
		});

		test('the result stays when the last goal is finished', async () => {
			await close514(success(), oneGoal({ complete: true }));
			expect(said()).toContain('January is closed');
			expect(said()).not.toContain('Close');
		});

		test('the result stays when the plan does not load after it', async () => {
			const screen = await show(january());
			await button('Log €514').click();
			await settle(screen, 0, success(), null);
			await expect.element(oldFigures()).toBeVisible();
			expect(said()).toContain('January is closed Summer in Japan €514');
			await expect.element(button(/^Log/)).not.toBeInTheDocument();
			await screen.rerender({
				data: { plan: closed().plan, notice: '', earning: [] }
			} as never);
			await expect.element(oldFigures()).not.toBeInTheDocument();
			expect(said()).toContain('Next one: 1 February. January is closed');
		});

		test('a warning stays with what was typed when the plan does not load after it', async () => {
			const lost =
				'Could not check that the month is closed. Look at the new figures before you try again.';
			const screen = await show(january());
			await box(NORMAL).click();
			await amountField().fill('300');
			await button('Log €300').click();
			await settle(screen, 0, failure(lost, true), null);
			await expect.element(section().getByRole('alert')).toHaveTextContent(lost);
			await expect.element(amountField()).toHaveValue(300);
			await expect.element(box(NORMAL)).toBeChecked();
			await expect.element(oldFigures()).toBeVisible();
			await expect.element(button('Try again')).toBeVisible();
			await expect.element(answer('€180 a month short')).toBeVisible();
			await screen.rerender({
				data: { plan: january(), notice: '', earning: [] }
			} as never);
			await expect.element(oldFigures()).not.toBeInTheDocument();
			expect(said()).toContain(lost);
			await expect.element(amountField()).toHaveValue(300);
		});

		test('there are new figures only when they are there', async () => {
			const changed = 'Your plan changed. Here are the new figures.';
			const screen = await show(january());
			await button('Log €514').click();
			await settle(screen, 0, failure(changed, true), null);
			const alert = section().getByRole('alert');
			await expect.element(alert.getByText('Your plan changed.', { exact: true })).toBeVisible();
			await screen.rerender({
				data: { plan: january(), notice: '', earning: [] }
			} as never);
			await expect.element(alert).toHaveTextContent(changed);
		});

		test('the month just closed is not offered again while the plan loads', async () => {
			const screen = await show(january());
			await button('Log €514').click();
			void sent[0].answer(success(), () => new Promise(() => {}));
			await expect.element(page.getByRole('heading', { name: 'January is closed' })).toBeVisible();
			await expect.element(button(/^Log/)).not.toBeInTheDocument();
			await screen.unmount();
		});

		test('a second month starts empty and has its own name', async () => {
			const next = closed().plan;
			next.calculatedAt = '2027-02-03T12:00:00Z';
			const screen = await show(january(short, '2027-02-03T12:00:00Z'));
			await box(TRANSFERS).click();
			await amountField().fill('300');
			await button('Log €300').click();
			await settle(screen, 0, success(), next);
			await expect.element(page.getByRole('heading', { name: 'Close February' })).toBeVisible();
			await expect.element(box(TRANSFERS)).not.toBeChecked();
			await button('Log €514').click();
			expect(sent[1].fields).toEqual([
				['month', '2027-02'],
				['currency', 'EUR'],
				['amount', '514']
			]);
			const february = closed({ month: '2027-02' });
			february.plan.openMonth = '2027-03';
			february.plan.calculatedAt = next.calculatedAt;
			await settle(screen, 1, success(february), february.plan);
			await expect.element(page.getByRole('heading', { name: 'February is closed' })).toBeVisible();
			expect(said()).not.toContain('January');
		});

		test('a failed send keeps what was typed', async () => {
			const screen = await show(january());
			await box(NORMAL).click();
			await amountField().fill('300');
			await button('Log €300').click();
			await settle(screen, 0, failure('Could not close the month. Try again.'));
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent('Could not close the month. Try again.');
			expect(said()).toContain('Could not close the month.');
			await expect.element(box(NORMAL)).toBeChecked();
			await expect.element(amountField()).toHaveValue(300);
			await expect.element(button('Log €300')).not.toHaveAttribute('aria-disabled', 'true');
			await expect.element(button('Log €300')).toHaveFocus();
		});

		test('a lost answer asks to look first, and keeps what was typed', async () => {
			const lost =
				'Could not check that the month is closed. Look at the new figures before you try again.';
			const screen = await show(january());
			await amountField().fill('300');
			await button('Log €300').click();
			await settle(screen, 0, failure(lost, true), january());
			await expect.element(page.getByRole('alert')).toHaveTextContent(lost);
			await expect.element(amountField()).toHaveValue(300);
		});

		test('no answer at all stays on the page', async () => {
			await show(january());
			await amountField().fill('300');
			await button('Log €300').click();
			await sent[0].answer({ type: 'error', data: {} });
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent('Something went wrong. Load the page again to see what was saved.');
			await expect.element(amountField()).toHaveValue(300);
		});

		test('a month that was closed elsewhere: the reason, and the next month', async () => {
			const screen = await show(january());
			await amountField().fill('300');
			await button('Log €300').click();
			const reason =
				'2027-01 is closed already, with the amount you confirmed then. Load the plan again.';
			await settle(screen, 0, failure(reason, true), closed().plan);
			expect(words(page.getByRole('alert').element())).toBe(
				'January is closed already, with the amount you confirmed then.'
			);
			await expect.element(page.getByRole('heading', { name: 'Close February' })).toBeVisible();
			await expect.element(amountField()).toHaveValue(514);
			// The button that had the focus is gone.
			await expect.element(page.getByRole('alert')).toHaveFocus();
			expect(page.getByRole('heading', { name: /is closed$/ }).elements()).toHaveLength(0);
		});

		describe('what is still owed', () => {
			const question = 'Is €2,180.12 what you still owe?';
			const owed = () => page.getByRole('spinbutton', { name: 'What you still owe, in EUR' });

			test('is asked only after closing', async () => {
				const screen = await show(january(debt));
				await expect.element(section()).toBeVisible();
				expect(said()).not.toContain('owe');
				await screen.unmount();
				await close514(
					success(closed(), [card, { ...card, id: 'loan', name: 'Loan', balance: 90 }])
				);
				expect(said()).toContain(`Credit card ${question}`);
				expect(said()).toContain('Loan Is €90 what you still owe?');
			});

			test('yes sends nothing', async () => {
				await close514(success(closed(), [card]));
				await button('Yes').click();
				await expect.element(section().getByText('Thanks.')).toBeVisible();
				expect(said()).not.toContain('owe');
				expect(sent).toHaveLength(1);
				expect(document.activeElement?.textContent).toContain('Thanks.');
			});

			test('no sends the right balance and the one asked about', async () => {
				const screen = await close514(success(closed(), [card]));
				const before = words(screen.container);
				await button("No, it's …").click();
				await expect.element(owed()).toHaveFocus();
				await owed().fill('2100.5');
				await button('Save').click();
				pressAgain('Save');
				expect(sent).toHaveLength(2);
				expect(sent[1].fields).toEqual([
					['goalId', 'card-id'],
					['shown', '2180.1234'],
					['balance', '2100.5']
				]);
				await settle(
					screen,
					1,
					{ type: 'success', data: { done: 'The balance is saved.' } },
					closed().plan
				);
				await expect.element(section().getByText('The balance is saved.')).toBeVisible();
				expect(words(screen.container)).toBe(
					before.replace(`${question} Yes No, it's …`, 'The balance is saved.')
				);
				expect(document.activeElement?.textContent).toContain('The balance is saved.');
			});

			test('a refusal stays beside the field', async () => {
				const screen = await close514(success(closed(), [card]));
				await button("No, it's …").click();
				await owed().fill('5');
				await button('Save').click();
				await settle(screen, 1, failure('Could not save the balance. Try again.'));
				await expect
					.element(page.getByRole('alert'))
					.toHaveTextContent('Could not save the balance. Try again.');
				await expect.element(owed()).toHaveValue(5);
				await expect.element(link('Choose a new date')).not.toBeInTheDocument();
				expect(said()).toContain('January is closed');
				await button('Cancel').click();
				await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
				expect(said()).toContain(question);
			});

			test('a date that has passed gets a link to the goal', async () => {
				const screen = await close514(success(closed(), [card]));
				await button("No, it's …").click();
				await owed().fill('5');
				await button('Save').click();
				await settle(screen, 1, failure("This goal's date has passed. Choose a new date first."));
				await expect.element(link('Choose a new date')).toHaveAttribute('href', '/goals/card-id');
			});
		});
	});

	test('in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		await show(january(short, '2027-02-03T12:00:00Z'));
		const text = words(page.getByRole('region', { name: 'Encontro com o dinheiro' }).element());
		expect(text).toContain('O mês de janeiro está aberto até 7 de fevereiro.');
		expect(text).toContain('O normal são 2496 €');
		expect(text).toContain('Car insurance em março, 620 €');
		await expect.element(button('Registar 514 €')).toBeEnabled();
	});
});

describe('yearly costs', () => {
	const section = () => page.getByRole('region', { name: 'Costs that come once a year' });
	const said = () => words(section().element());
	const items = () => [...section().element().querySelectorAll('.costs > li')].map(words);
	const name = () => page.getByRole('textbox', { name: 'Name' });
	const value = () => page.getByRole('spinbutton', { name: /^Amount in/ });
	const month = () => page.getByRole('combobox', { name: 'Month' });
	const ADD = 'Add a yearly cost';
	const oldList = 'This list is from before. It may lack your last change.';

	test('come in order, the next one first', async () => {
		const first = await show(plan(short));
		expect(items()).toEqual([
			'Car insurance, March €620 Edit Remove',
			'Home insurance, June €180 Edit Remove',
			'Christmas and birthdays, December €900 Edit Remove',
			'€1,300 a year not found yet'
		]);
		await first.unmount();
		const p = plan(short);
		p.calculatedAt = '2027-03-31T12:00:00Z';
		await show(p);
		expect(items().map((text) => text.split(',')[0])).toEqual([
			'Home insurance',
			'Christmas and birthdays',
			'Car insurance',
			'€1'
		]);
	});

	test.each([
		['a year that keeps more', () => realNumber({ amount: 900 })],
		['nothing missing', () => typicalMonth({ notFound: 0 })],
		['entered spending', () => realNumber({ spendingSource: 'entered' })],
		['no typical month', () => plan(numbers)]
	])('says nothing is missing when that is not known: %s', async (_name, make) => {
		await show(make());
		await expect.element(section()).toBeVisible();
		expect(said()).not.toContain('not found');
	});

	test('none yet', async () => {
		await show(plan(numbers));
		expect(said()).toContain(
			"Add the costs that don't come every month, such as insurance or gifts."
		);
		await expect.element(button(ADD)).toBeVisible();
	});

	test.each([
		['belowZero', belowZero],
		['numbers', numbers],
		['noGoals', noGoals],
		['spare', spare]
	])('are there: %s', async (_name, fixture) => {
		await show(plan(fixture));
		await expect.element(section()).toBeVisible();
	});

	test('are not there before set-up', async () => {
		await show(plan(notSetUpWithGoals));
		await expect.element(section()).not.toBeInTheDocument();
	});

	test('a new one is sent with the currency of the plan', async () => {
		await show(plan(short));
		await button(ADD).click();
		await expect.element(name()).toHaveFocus();
		await expect.element(name()).toHaveAttribute('maxlength', '80');
		await name().fill('Tyres');
		await value().fill('240.50');
		await month().selectOptions('October');
		await button('Save').click();
		expect(posted).toEqual({
			action: '?/saveCost',
			fields: [
				['currency', 'EUR'],
				['name', 'Tyres'],
				['amount', '240.50'],
				['month', '10']
			]
		});
	});

	test('one is changed in its place', async () => {
		await show(plan(short));
		await button('Edit: Home insurance').click();
		await expect.element(name()).toHaveValue('Home insurance');
		await expect.element(name()).toHaveFocus();
		await expect.element(value()).toHaveValue(180);
		await expect.element(month()).toHaveValue('6');
		await value().fill('190');
		await button('Save').click();
		expect(posted?.fields).toEqual([
			['id', short.yearlyCosts[1].id],
			['currency', 'EUR'],
			['name', 'Home insurance'],
			['amount', '190'],
			['month', '6']
		]);
		await button('Cancel').click();
		await expect.element(name()).not.toBeInTheDocument();
		await expect.element(button('Edit: Home insurance')).toHaveFocus();
	});

	test('a cost keeps the currency it was entered in', async () => {
		await show(plan(mixedCurrencies));
		expect(items()[0]).toBe('Travel insurance, May $110 Edit Remove');
		await button('Edit: Travel insurance').click();
		await expect.element(page.getByRole('spinbutton', { name: 'Amount in USD' })).toHaveValue(110);
		await button('Save').click();
		expect(posted?.fields).toContainEqual(['currency', 'USD']);
	});

	test('only the way to add one is gold', async () => {
		await show(plan(short));
		const colour = (element: Element) => getComputedStyle(element).color;
		const text = colour(section().element());
		for (const action of ['Edit: Car insurance', 'Remove: Car insurance'])
			expect(colour(button(action).element())).toBe(text);
		expect(colour(button(ADD).element())).not.toBe(text);
		await button('Remove: Car insurance').click();
		expect(colour(button('Keep it').element())).toBe(text);
		await button(ADD).click();
		expect(colour(button('Cancel').element())).toBe(text);
	});

	test('one is removed after a question in its place', async () => {
		const asked = vi.spyOn(window, 'confirm');
		await show(plan(short));
		await button('Remove: Car insurance').click();
		const question = page.getByRole('group', { name: 'Remove Car insurance?' });
		await expect.element(question).toBeVisible();
		await expect.element(button('Keep it')).toHaveFocus();
		await button('Keep it').click();
		expect(posted).toBeNull();
		await expect.element(button('Remove: Car insurance')).toHaveFocus();
		await button('Remove: Car insurance').click();
		await button('Remove').click();
		expect(posted).toEqual({ action: '?/deleteCost', fields: [['id', short.yearlyCosts[0].id]] });
		expect(asked).not.toHaveBeenCalled();
		asked.mockRestore();
	});

	/** A new cost, sent. */
	async function add() {
		const screen = await show(plan(short));
		await button(ADD).click();
		await name().fill('Tyres');
		await value().fill('240.5');
		await month().selectOptions('October');
		await button('Save').click();
		return screen;
	}

	describe('when it is sent', () => {
		sending();
		const saved = { type: 'success', data: { done: 'The yearly cost is saved.' } } as const;

		test('a saved one joins the list', async () => {
			const screen = await add();
			pressAgain('Save');
			expect(sent).toHaveLength(1);
			const next = plan(short);
			next.yearlyCosts.push({
				id: 'tyres',
				name: 'Tyres',
				amount: 240.5,
				currency: 'EUR',
				month: 10
			});
			await settle(screen, 0, saved, next);
			await expect.element(name()).not.toBeInTheDocument();
			expect(items()[2]).toBe('Tyres, October €240.50 Edit Remove');
			expect(said()).toContain('The yearly cost is saved.');
			await expect.element(page.getByRole('status')).toHaveTextContent('');
			await expect.element(button(ADD)).toHaveFocus();
			await button(ADD).click();
			await expect.element(name()).toHaveValue('');
			expect(said()).not.toContain('is saved');
		});

		test('a refusal stays beside its form, with what was typed', async () => {
			const screen = await add();
			await settle(screen, 0, {
				type: 'failure',
				data: { problem: 'You can have at most 100 yearly costs' }
			});
			const alert = page.getByRole('alert');
			await expect.element(alert).toHaveTextContent('You can have at most 100 yearly costs');
			expect(alert.element().closest('form')).toBe(name().element().closest('form'));
			await expect.element(name()).toHaveValue('Tyres');
			await expect.element(value()).toHaveValue(240.5);
			await expect.element(month()).toHaveValue('10');
			await expect.element(button('Save')).toHaveFocus();
			await button('Edit: Car insurance').click();
			await expect.element(alert).not.toBeInTheDocument();
		});

		test('a lost answer shows the list again and keeps the form', async () => {
			const screen = await add();
			const next = plan(short);
			next.yearlyCosts.push({
				id: 'tyres',
				name: 'Tyres',
				amount: 240.5,
				currency: 'EUR',
				month: 10
			});
			const lost = 'Could not check that the cost is saved. Look at the list before you try again.';
			await settle(screen, 0, { type: 'failure', data: { problem: lost, reload: true } }, next);
			await expect.element(page.getByRole('alert')).toHaveTextContent(lost);
			expect(items()[2]).toContain('Tyres, October');
			await expect.element(name()).toHaveValue('Tyres');
		});

		test('a warning stays with what was typed when the plan does not load after it', async () => {
			const lost = 'Could not check that the cost is saved. Look at the list before you try again.';
			const screen = await add();
			await settle(screen, 0, { type: 'failure', data: { problem: lost, reload: true } }, null);
			await expect.element(section().getByRole('alert')).toHaveTextContent(lost);
			await expect.element(name()).toHaveValue('Tyres');
			await expect.element(value()).toHaveValue(240.5);
			await expect.element(month()).toHaveValue('10');
			await expect.element(oldFigures()).toBeVisible();
			expect(said()).toContain(oldList);
			await screen.rerender({
				data: { plan: plan(short), notice: '', earning: [] }
			} as never);
			await expect.element(oldFigures()).not.toBeInTheDocument();
			expect(said()).not.toContain(oldList);
			await expect.element(name()).toHaveValue('Tyres');
		});

		test('a saved one is not in the list when the plan does not load after it', async () => {
			const screen = await add();
			expect(said()).not.toContain(oldList);
			await settle(screen, 0, saved, null);
			expect(said()).toContain(`The yearly cost is saved. ${oldList}`);
			expect(said()).not.toContain('Tyres');
			const next = plan(short);
			next.yearlyCosts.push({
				id: 'tyres',
				name: 'Tyres',
				amount: 240.5,
				currency: 'EUR',
				month: 10
			});
			await screen.rerender({ data: { plan: next, notice: '', earning: [] } } as never);
			expect(said()).toContain('Tyres, October');
			expect(said()).not.toContain(oldList);
		});

		test('two answers at once both stay out of the top of the page', async () => {
			const p = plan(short);
			p.calculatedAt = '2027-01-15T12:00:00Z';
			const screen = await show(p);
			await button(ADD).click();
			await button('Save').click();
			await button('Log €514').click();
			const refusal = (problem: string) => ({ type: 'failure', data: { problem } });
			const [cost, closing] = ['Give the cost', 'Could not close'].map(refusal);
			let go = () => {};
			const waits = new Promise<void>((resolve) => {
				go = resolve;
			});
			const first = sent[0].answer(cost, async () => {
				await waits;
				await screen.rerender({ form: cost.data } as never);
			});
			await sent[1].answer(closing, () => screen.rerender({ form: closing.data } as never));
			go();
			await first;
			await tick();
			expect(page.getByRole('alert').elements().map(words)).toEqual([
				'Could not close',
				'Give the cost'
			]);
		});

		test('a changed one gives the focus back to its button', async () => {
			const screen = await show(plan(short));
			await button('Edit: Home insurance').click();
			await value().fill('190');
			await button('Save').click();
			const next = plan(short);
			next.yearlyCosts[1].amount = 190;
			await settle(screen, 0, saved, next);
			expect(items()[1]).toBe('Home insurance, June €190 Edit Remove');
			await expect.element(button('Edit: Home insurance')).toHaveFocus();
		});

		test('a removed one leaves the focus on the list', async () => {
			const screen = await show(plan(short));
			await button('Remove: Car insurance').click();
			await button('Remove').click();
			pressAgain('Remove');
			expect(sent).toHaveLength(1);
			await settle(screen, 0, {
				type: 'failure',
				data: { problem: 'Could not remove the yearly cost. Try again.' }
			});
			await expect
				.element(page.getByRole('alert'))
				.toHaveTextContent('Could not remove the yearly cost. Try again.');
			await button('Remove').click();
			const next = plan(short);
			next.yearlyCosts.shift();
			await settle(
				screen,
				1,
				{ type: 'success', data: { done: 'The yearly cost is removed.' } },
				next
			);
			expect(items()[0]).toContain('Home insurance');
			expect(said()).toContain('The yearly cost is removed.');
			await expect.element(button(ADD)).toHaveFocus();
		});

		test('one whose removal had no answer is removed when it is gone', async () => {
			const screen = await show(plan(short));
			await button('Remove: Car insurance').click();
			await button('Remove').click();
			const data = { problem: CHANGE_UNSURE, reload: true };
			await settle(screen, 0, { type: 'failure', status: 502, data }, plan(short));
			await expect.element(section().getByRole('alert')).toHaveTextContent(CHANGE_UNSURE);
			await button('Remove').click();
			const next = plan(short);
			next.yearlyCosts.shift();
			await settle(screen, 1, { type: 'failure', status: 502, data }, next);
			await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
			expect(said()).toContain('The yearly cost is removed.');
			await expect.element(button(ADD)).toHaveFocus();
		});

		test('another form cannot open while one is being sent', async () => {
			await add();
			await button('Edit: Car insurance').click();
			await button('Cancel').click();
			await expect.element(name()).toHaveValue('Tyres');
		});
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

	test('a plan that did not load again stays, and says so in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		const screen = await show(plan(short));
		await screen.rerender({ data: { plan: null, notice: '', earning: [] } } as never);
		await expect.element(answer('Faltam 180 € por mês')).toBeVisible();
		const alert = page.getByRole('alert');
		await expect.element(alert).toBeVisible();
		expect(words(alert.element())).toBe(
			'Não foi possível carregar os novos valores, por isso estes são os anteriores. Tentar novamente'
		);
		expect(screen.text()).toContain(
			'Esta lista é a anterior. Pode faltar-lhe a sua última alteração.'
		);
	});

	test('there are new figures only when they are there', async () => {
		const form = { problem: 'Your plan changed. Here are the new figures.', reload: true };
		const screen = await show(plan(short));
		await screen.rerender({
			data: { plan: null, notice: '', earning: [] },
			form
		} as never);
		await expect.element(page.getByText('Your plan changed.', { exact: true })).toBeVisible();
		await expect.element(button('Try again')).toBeVisible();
		await screen.rerender({
			data: { plan: plan(short), notice: '', earning: [] },
			form
		} as never);
		await expect.element(page.getByText(form.problem)).toBeVisible();
	});

	test('there is a new goal only when it is there', async () => {
		const form = { problem: 'This goal changed in the meantime. Here is what it is now.' };
		const screen = await show(plan(short), { form });
		await expect.element(page.getByText(form.problem)).toBeVisible();
		await screen.rerender({ data: { plan: null, notice: '', earning: [] }, form } as never);
		await expect
			.element(page.getByText('This goal changed in the meantime.', { exact: true }))
			.toBeVisible();
	});

	test('works without the limit', async () => {
		await render(Page, {
			data: {
				plan: plan(short),
				activeGoalLimit: null,
				isPro: null,
				notice: '',
				earning: []
			},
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
			notice: 'The goal is saved.'
		});
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Could not change the goal. Try again.');
		await expect.element(page.getByText('The goal is saved.')).not.toBeInTheDocument();
	});

	test('what another endpoint said', async () => {
		await show(plan(short), { notice: 'The goal is saved.' });
		await expect.element(page.getByRole('status')).toHaveTextContent('The goal is saved.');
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

	/** Every text of the two sections, with each form open once. */
	async function everyText(locale: 'en' | 'pt-PT') {
		app.page.data.locale = locale;
		sent.length = 0;
		const found = new Set<string>();
		const p = plan(short);
		p.calculatedAt = '2027-02-03T12:00:00Z';
		p.goals[0].loggedThisMonth = 100;
		const screen = await show(p);
		const look = () => {
			for (const section of lastTwo(screen.container))
				for (const text of texts(section)) found.add(text);
		};
		look();
		const press = async (selector: string) => {
			const pressed = screen.container.querySelector<HTMLElement>(selector);
			expect(pressed, selector).not.toBeNull();
			pressed!.click();
			await tick();
			look();
		};
		await press('.costs li button');
		await press('.costs form button[type=button]');
		await press('.costs li button + button');
		await press('.add');
		const field = screen.container.querySelector<HTMLInputElement>('input[name=amount]')!;
		for (const text of ['', '-1', '0', '400']) {
			field.value = text;
			field.dispatchEvent(new Event('input', { bubbles: true }));
			await tick();
			look();
		}
		await press('form[action="?/closeMonth"] button');
		const month = structuredClone(close) as unknown as MoneyPlanClosedMonth;
		month.unallocated = 20;
		month.logged.push({ goalId: 'gone', amount: 1, currency: 'EUR' });
		const debts = ['a', 'b'].map((id) => ({
			id,
			name: 'Credit card',
			balance: 9,
			currency: 'EUR'
		}));
		const data = { done: 'The month is closed.', closed: month, debts };
		await settle(screen, 0, { type: 'success', data }, month.plan);
		look();
		await press('.debts button');
		await press('.debts button + button');
		await press('.debts form button');
		const problem = "This goal's date has passed. Choose a new date first.";
		await settle(screen, 1, { type: 'failure', data: { problem } });
		look();
		await screen.unmount();
		return found;
	}

	describe('of the money date and the yearly costs', () => {
		sending();

		test('leaves no English', async () => {
			const before = await everyText('en');
			const after = await everyText('pt-PT');
			expect(before.size).toBeGreaterThan(40);
			expect([...after].filter((text) => before.has(text))).toEqual([]);
		});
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
			realNumber(
				{ monthlyIncome: 3260, monthlySpending: 3380, spendingSource: 'recorded' },
				belowZero
			)
		);
		expect(missing.text()).toContain('Em 12 meses, saíram mais 1440 € do que entraram.');
		await missing.unmount();
		const p = plan(belowZero);
		p.available = 0;
		await show(p);
		await expect.element(answer('Não sobra nada por mês para objetivos')).toBeVisible();
	});

	test('says what a month is with entered spending', async () => {
		app.page.data.locale = 'pt-PT';
		const month = await show(realNumber({ spendingSource: 'entered', amount: 764 }));
		await expect
			.element(page.getByRole('heading', { name: 'Um mês, como o introduziu' }))
			.toBeVisible();
		expect(figure('O que gasta')).toEqual(['2496 €']);
		expect(month.text()).toContain('Um mês normal corresponde ao que introduziu.');
		await month.unmount();
		const more = await show(realNumber({ spendingSource: 'entered', amount: 900 }));
		expect(more.text()).toContain('Com o que introduziu, fica com mais: 900 € por mês.');
		await more.unmount();
		const { text } = await show(plan(numbers));
		expect(text()).toContain('O que recebeu e o que gastou. O extrato bancário tem os dois.');
	});

	test('a parked goal waits, in every message', async () => {
		app.page.data.locale = 'pt-PT';
		const parked = await show(plan(short), { form: { done: 'The goal is parked.' } });
		await expect.element(page.getByRole('status')).toHaveTextContent('O objetivo está em espera.');
		await parked.unmount();
		await show(plan(short), {
			form: { problem: 'Free includes 2 active goals. Park one, or see Pro.' }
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

test.each([
	[390, false],
	[1280, true]
])('the money date and the yearly costs at %s px', async (width, beside) => {
	await page.viewport(width, 900);
	const { container } = await show(plan(short));
	const [date, costs] = lastTwo(container).map((section) => section.getBoundingClientRect());
	expect(costs.left > date.right).toBe(beside);
	expect(costs.top === date.top).toBe(beside);
	expect(costs.top >= date.bottom).toBe(!beside);
});

test('the yearly costs take the row when there is no money date', async () => {
	const { container } = await show(plan(noGoals));
	const [from, costs] = lastTwo(container).map((section) => section.getBoundingClientRect());
	expect(costs.width).toBe(from.width);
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

describe.each(['en', 'pt-PT'])('the last two sections on a phone, %s', (locale) => {
	sending();

	test('fit, and are large enough to touch', async () => {
		app.page.data.locale = locale;
		await page.viewport(390, 900);
		const p = plan(short);
		p.calculatedAt = '2027-01-15T12:00:00Z';
		p.goals[0].loggedThisMonth = 100;
		const long = 'A very long name for a cost that nobody would ever want to read twice, not once';
		p.yearlyCosts[0].name = p.yearlyCosts[1].name = long;
		p.yearlyCosts[1].amount = 1_234_567.89;
		p.yearlyCosts[2].name = 'x'.repeat(80);
		const screen = await show(p);
		const press = async (selector: string) => {
			screen.container.querySelector<HTMLElement>(selector)!.click();
			await tick();
		};
		const check = () => {
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
			for (const target of lastTwo(screen.container).flatMap((section) => [
				...section.querySelectorAll(
					'button, a, .check, input:not([type=checkbox], [type=hidden]), select'
				)
			])) {
				const { width, height } = target.getBoundingClientRect();
				expect(Math.min(width, height), words(target)).toBeGreaterThanOrEqual(44);
			}
		};
		check();
		await press('.costs li button');
		check();
		await press('.costs form button[type=button]');
		await press('.costs li button + button');
		check();
		await press('.add');
		check();
		await press('form[action="?/closeMonth"] button');
		const month = structuredClone(close) as unknown as MoneyPlanClosedMonth;
		month.plan.goals[0].name = long;
		const debts = [{ id: 'a', name: 'x'.repeat(80), balance: 1_234_567.89, currency: 'EUR' }];
		await settle(
			screen,
			0,
			{ type: 'success', data: { done: 'x', closed: month, debts } },
			month.plan
		);
		check();
		await press('.debts button + button');
		check();
	});
});
