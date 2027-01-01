import { tick } from 'svelte';
import { SvelteURL } from 'svelte/reactivity';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import debts from '#lib/features/dashboard/goals/__fixtures__/debt.json';
import leftOut from '#lib/features/dashboard/goals/__fixtures__/left-out.json';
import sideBySide from '#lib/features/dashboard/goals/__fixtures__/side-by-side.json';
import belowZero from '#lib/features/dashboard/goals/__fixtures__/belowZero.json';
import fourMonths from '#lib/features/dashboard/goals/__fixtures__/four-months.json';
import empty from '#lib/features/dashboard/goals/__fixtures__/not-set-up-empty.json';
import notSetUp from '#lib/features/dashboard/goals/__fixtures__/not-set-up-with-goals.json';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';
import type {
	MoneyPlan,
	MoneyPlanGoal,
	MoneyPlanRealNumber
} from '#lib/features/dashboard/goals/plan-types.js';
import type { GoalPlan } from '#lib/features/dashboard/goals/types.js';
import portuguese from '#lib/i18n/pt-PT.json';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/goals/setup'), state: {} }
}));
vi.mock('$app/state', () => app);
const navigation = vi.hoisted(() => ({
	after: [] as ((n: unknown) => void)[],
	goto: vi.fn<
		(to: string, options?: { state?: object; replaceState?: boolean }) => Promise<void>
	>(),
	retry: vi.fn<() => Promise<void>>(async () => {})
}));
vi.mock('$app/navigation', () => ({
	invalidateAll: navigation.retry,
	goto: navigation.goto,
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

/** What the preview was asked, each answered by hand. */
let asked: { settings: object; answer: (body: unknown, status?: number) => Promise<void> }[];
const settled = async () => {
	await vi.advanceTimersByTimeAsync(0);
	await tick();
};
const waited = async () => {
	await vi.advanceTimersByTimeAsync(250);
	await tick();
};

const arrive = async (type: string) => {
	await tick();
	for (const callback of navigation.after) callback({ type });
	await tick();
};
/** The browser goes to another address, as after goto or its Back button. */
const visit = async (to: string, state: object = {}, type = 'goto') => {
	app.page.url.href = new URL(to, app.page.url).href;
	app.page.state = state;
	await arrive(type);
};

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	sent.length = 0;
	asked = [];
	navigation.after.length = 0;
	navigation.retry.mockClear();
	navigation.goto.mockReset();
	navigation.goto.mockImplementation((to, options) =>
		to.startsWith('/goals/setup') ? visit(to, options?.state) : Promise.resolve()
	);
	app.page.data.locale = 'en';
	app.page.url = new SvelteURL('http://x/goals/setup');
	app.page.state = {};
	const real = window.fetch.bind(window);
	vi.spyOn(window, 'fetch').mockImplementation((url, init) => {
		if (url !== '/goals/preview') return real(url, init);
		return new Promise((resolve) => {
			const input = JSON.parse(init!.body as string) as { settings: object };
			asked.push({
				settings: input.settings,
				answer: async (body, status = 200) => {
					resolve(Response.json(body, { status }));
					await settled();
				}
			});
		});
	});
	await page.viewport(1440, 900);
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const plan = (fixture: unknown, real: Partial<MoneyPlanRealNumber> = {}) => {
	const p = structuredClone(fixture) as MoneyPlan;
	Object.assign(p.realNumber, real);
	return p;
};
const noMonth = (p: MoneyPlan): MoneyPlan => ({ ...p, typicalMonth: null });
const currencies = [
	{ value: 'EUR', label: 'Euro (EUR)' },
	{ value: 'USD', label: 'US Dollar (USD)' }
];
const words = (element: Element | null) => (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** The goals of a plan, as they are stored. */
const stored = (p: MoneyPlan, kind = 'savings') =>
	[...p.goals, ...p.parked].map(({ id, name, currency, targetAmount, targetMonth }, i) => ({
		id,
		name,
		kind,
		targetAmount,
		baseCurrency: currency,
		goalType: 'custom',
		targetDate: `${targetMonth}-28`,
		status: i < p.goals.length ? 'active' : 'paused'
	})) as unknown as GoalPlan[];
async function show(shown: MoneyPlan | null, address = '?step=2', more: object = {}) {
	app.page.url.search = address;
	let data = {
		plan: null as MoneyPlan | null,
		goals: null as GoalPlan[] | null,
		currencies,
		portfolios: [{ id: '44444444-4444-4444-8444-444444444444', name: 'Growth' }],
		activeGoalLimit: null,
		parkedLimit: null,
		today: '2026-12-31'
	};
	const props = (p: MoneyPlan | null, form: unknown, change: object = {}) => {
		data = { ...data, plan: p, goals: p && stored(p), ...change };
		return { data, form } as never;
	};
	const screen = await render(Page, props(shown, null, more));
	return {
		container: screen.container,
		unmount: () => screen.unmount(),
		text: () => words(screen.container),
		/** The page with another plan. */
		again: (p: MoneyPlan | null, form: unknown = null, change: object = {}) =>
			screen.rerender(props(p, form, change))
	};
}

const field = (name: string) => page.getByLabelText(name, { exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });
const link = (name: string) => page.getByRole('link', { name, exact: true });
const heading = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
const HAVE = 'What do you really have?';
const REST = 'Where does the rest go?';
const WANT = 'What do you want?';
const COST = 'What will it cost, and when?';
const OWE = 'What do you owe?';
const PLACE = 'Where does this money live?';
const GUESS = 'Your guess, each month';
const IN = 'Money in, after tax, 12 months';
const OUT = 'What you spent, 12 months';
const IN_A_MONTH = 'Money in, after tax, a month';
const OUT_A_MONTH = 'What you spend, a month';
const SHARE = 'Include a share of what comes once a year, such as insurance.';
const success = (p: MoneyPlan) => ({
	type: 'success',
	status: 200,
	data: { done: 'Your numbers are saved.', plan: p }
});
const refused = (data: object) => ({ type: 'failure', status: 400, data });
/** Saves, and goes on to what comes next. */
async function save(screen: { again: (p: MoneyPlan | null) => Promise<void> }, p: MoneyPlan) {
	document.querySelector<HTMLElement>('form [data-nq-btn=primary]')!.click();
	await tick();
	await sent.at(-1)!.answer(success(p), () => screen.again(p));
	await tick();
}

describe('the frame', () => {
	test('opens on the first step, with the way out', async () => {
		await show(plan(notSetUp), '');
		await expect.element(heading(WANT)).toBeVisible();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Set up goals');
		const bar = page.getByRole('progressbar');
		await expect.element(bar).toHaveAttribute('aria-valuetext', 'Step 1 of 4');
		await expect.element(link('Close')).toHaveAttribute('href', '/goals');
		await expect.element(button('Back')).not.toBeInTheDocument();
	});

	test.each([
		['?step=1', WANT],
		['?step=2', HAVE],
		['?step=3', REST],
		['?step=9', WANT],
		['?step=2.5', WANT],
		['?step=', WANT]
	])('%s opens a step', async (address, name) => {
		await show(plan(notSetUp), address);
		await expect.element(heading(name)).toBeVisible();
	});

	test('the heading takes the focus forwards and back, and not when the page loads', async () => {
		const screen = await show(plan(notSetUp));
		await arrive('enter');
		expect(document.activeElement).toBe(document.body);
		await arrive('link');
		await expect.element(heading(HAVE)).toHaveFocus();
		await save(screen, plan(short));
		await expect.element(heading(REST)).toHaveFocus();
		await expect
			.element(page.getByRole('progressbar'))
			.toHaveAttribute('aria-valuetext', 'Step 3 of 4');
		await visit('/goals/setup?step=2', {}, 'popstate');
		await expect.element(heading(HAVE)).toHaveFocus();
	});

	test('Back goes back in the history after a step, and else to the step before', async () => {
		const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
		const screen = await show(plan(notSetUp));
		await save(screen, plan(short));
		await button('Back').click();
		expect(back).toHaveBeenCalledOnce();
		await visit('/goals/setup?step=3');
		await button('Back').click();
		expect(back).toHaveBeenCalledOnce();
		expect(navigation.goto).toHaveBeenLastCalledWith('/goals/setup?step=2', { replaceState: true });
		await expect.element(heading(HAVE)).toHaveFocus();
	});

	test('what was typed is there after going back', async () => {
		const screen = await show(plan(notSetUp));
		await field(GUESS).fill('700');
		await field(IN).fill('40000');
		const saved = plan(short, { monthlyIncome: 3333.33, incomeSource: 'entered' });
		await save(screen, saved);
		await visit('/goals/setup?step=2', {}, 'popstate');
		await expect.element(field(GUESS)).toHaveValue(700);
		await expect.element(field(IN)).toHaveValue(40000);
		await waited();
		expect(asked.at(-1)!.settings).toEqual({ currency: 'EUR', guess: 700, monthlyIncome: 3333.33 });
	});

	test('a plan that does not load can be tried again', async () => {
		const { again, text } = await show(null);
		await expect.element(page.getByText('Could not load your goals.')).toBeVisible();
		expect(text()).not.toContain(HAVE);
		await button('Try again').click();
		expect(navigation.retry).toHaveBeenCalled();
		await again(plan(notSetUp));
		await expect.element(heading(HAVE)).toBeVisible();
	});

	test('says what an action did that was sent before the page was ready', async () => {
		const { again } = await show(plan(notSetUp));
		await again(plan(notSetUp), { problem: 'Could not read your numbers. Enter them again.' });
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Could not read your numbers. Enter them again.');
	});
});

describe('the numbers', () => {
	const result = () => words(document.querySelector('[aria-live=polite]'));

	test('are those of the plan, with where they come from', async () => {
		const { text } = await show(plan(notSetUp));
		await expect.element(field(GUESS)).toHaveValue(null);
		await expect.element(field(IN)).toHaveValue(39120);
		await expect.element(field(OUT)).toHaveValue(32952);
		await expect
			.element(field(IN))
			.toHaveAccessibleDescription(
				'EUR Taken from the salary in your budget. That is what you planned, so change it if less came in.'
			);
		await expect
			.element(field(OUT))
			.toHaveAccessibleDescription(
				'EUR From your spending log, 12 of 12 months. Your share only, without money you set aside for the future.'
			);
		expect(text()).toContain('First a guess, then the last 12 months. Most people guess too high.');
		expect(result()).toBe('You really have €514 a month');
		await expect.element(button('Use €514')).toBeVisible();
		await waited();
		expect(asked).toEqual([]);
	});

	test('of 4 months, which are named', async () => {
		const { text } = await show(plan(fourMonths, { incomeSource: 'entered' }));
		await expect.element(field('Money in, after tax, 4 months')).toHaveValue(13040);
		await expect.element(field('What you spent, 4 months')).toHaveValue(10984);
		expect(text()).toContain(
			'First a guess, then the months in your spending log: August to November. Most people guess too high.'
		);
		expect(text()).toContain('From your spending log, 4 of 12 months.');
		expect(text()).not.toContain('salary in your budget');
	});

	test('of one month when none is counted, and nothing about a source that is not there', async () => {
		const { text } = await show(plan(empty));
		await expect.element(field('Money in, after tax, a month')).toHaveValue(null);
		await expect.element(field('What you spend, a month')).toHaveValue(null);
		expect(text()).toContain('First a guess, then a normal month. Most people guess too high.');
		expect(text()).not.toMatch(/budget|spending log|€/);
		expect(result()).toBe('Enter what came in and what you spent to see what you really have.');
		await expect.element(button('Save')).toBeVisible();
	});

	test.each([0, 4, 12])('of a month when entered before, with %i in the log', async (used) => {
		const p = plan(notSetUp, { incomeSource: 'entered', spendingSource: 'entered' });
		p.realNumber.monthsUsed.length = used;
		const { text } = await show(p);
		await expect.element(field(IN_A_MONTH)).toHaveValue(3260);
		await expect.element(field(OUT_A_MONTH)).toHaveValue(2746);
		await expect.element(field(OUT_A_MONTH)).toHaveAccessibleDescription(`EUR ${SHARE}`);
		expect(text()).toContain('First a guess, then a normal month. Most people guess too high.');
		expect(text()).not.toMatch(/\d+ months/);
		await field(OUT_A_MONTH).fill('2500');
		await waited();
		expect(asked[0].settings).toEqual({ currency: 'EUR', monthlySpending: 2500 });
	});

	test('of the one month in the log', async () => {
		const { text } = await show(plan(notSetUp, { monthsUsed: ['2026-11'] }));
		await expect.element(field(IN_A_MONTH)).toHaveValue(3260);
		await expect.element(field(OUT_A_MONTH)).toHaveValue(2746);
		expect(text()).toContain('From your spending log, 1 of 12 months.');
	});

	test.each([
		[
			{ monthlyIncome: null, incomeSource: null },
			'Enter what came in to see what you really have.'
		],
		[
			{ monthlySpending: null, spendingSource: null },
			'Enter what you spent to see what you really have.'
		]
	] as const)('one of the two is missing: %o', async (real, says) => {
		const needs = 'monthlyIncome' in real ? ['income'] : ['spending'];
		await show({ ...plan(notSetUp, { ...real, amount: null }), needs } as MoneyPlan);
		expect(result()).toBe(says);
		await expect.element(button('Save')).toBeVisible();
	});

	test.each([
		[{ guess: 700 }, '€186 less than you guessed'],
		[{ guess: 400 }, '€114 more than you guessed'],
		[{ guess: 514.2 }, 'Just what you guessed']
	])('next to the guess: %o', async (real, says) => {
		await show(plan(short, real));
		expect(result()).toBe(`You really have €514 a month ${says}`);
	});

	test('below zero, and nothing left, in words', async () => {
		const below = await show(plan(belowZero));
		expect(result()).toBe('€120 a month short of zero');
		await expect.element(button('Save')).toBeVisible();
		await below.unmount();
		await show(plan(belowZero, { amount: 0.3 }));
		expect(result()).toBe('Nothing left for goals each month');
		await expect.element(button('Save')).toBeVisible();
	});

	test('what else is in the figure', async () => {
		const extra = plan(short, { yearlyCostsNotInSpending: 51.67 });
		await show({ ...extra, extraPerMonth: 100, available: extra.available! + 100 });
		expect(result()).toContain(
			'This counts €52 a month of yearly costs that are not in your spending.'
		);
		expect(result()).toContain(
			'You add €100 a month on top. That makes €614 a month for your goals.'
		);
	});

	test('a change asks the server, and the button waits for its answer', async () => {
		await show(plan(notSetUp));
		await field(GUESS).fill('700');
		await field(OUT).fill('30000');
		await expect.element(button('Save')).toBeVisible();
		await waited();
		expect(asked).toHaveLength(1);
		expect(asked[0].settings).toEqual({ currency: 'EUR', guess: 700, monthlySpending: 2500 });
		await asked[0].answer(plan(notSetUp, { amount: 760, guess: 700 }));
		expect(result()).toBe('You really have €760 a month €60 more than you guessed');
		await expect.element(button('Use €760')).toBeVisible();
		await field(OUT).fill('30001');
		await expect.element(button('Save')).toBeVisible();
		await waited();
		await asked[1].answer({ problem: 'x' }, 503);
		expect(result()).toBe('Could not work that out. You can still save your numbers.');
		await expect.element(button('Save')).toBeVisible();
	});

	test('back at what was there it is not a change', async () => {
		await show(plan(notSetUp));
		await field(OUT).fill('1');
		await field(OUT).fill('32952');
		await expect.element(button('Use €514')).toBeVisible();
		await waited();
		expect(asked).toEqual([]);
		await button('Use €514').click();
		expect(sent[0].fields).not.toHaveProperty('monthlySpending');
	});

	test('an emptied field says what counts then', async () => {
		await show(plan(notSetUp));
		await field(IN).fill('');
		await field(OUT).fill('');
		await waited();
		expect(asked[0].settings).toEqual({
			currency: 'EUR',
			monthlyIncome: null,
			monthlySpending: null
		});
		await asked[0].answer(plan(notSetUp));
		await expect
			.element(field(IN))
			.toHaveAccessibleDescription('EUR Left empty, the salary in your budget counts.');
		await expect
			.element(field(OUT))
			.toHaveAccessibleDescription('EUR Left empty, your spending log counts.');
		expect(result()).toBe('You really have €514 a month');
	});

	test('a total for fewer months than a year asks for a share of the yearly costs', async () => {
		const four = await show(plan(fourMonths));
		const spent = field('What you spent, 4 months');
		await expect.element(spent).toHaveAccessibleDescription(/^EUR From your spending log/);
		await spent.fill('8000');
		await expect.element(spent).toHaveAccessibleDescription(`EUR ${SHARE}`);
		await spent.fill('');
		await expect.element(spent).toHaveAccessibleDescription(/Left empty/);
		await four.unmount();
		const entered = { spendingSource: 'entered', monthlySpending: 2000 } as const;
		const one = await show(plan(empty, entered));
		await expect
			.element(field('What you spend, a month'))
			.toHaveAccessibleDescription(`EUR ${SHARE}`);
		await one.unmount();
		await show(plan(short));
		await field(OUT).fill('1');
		await expect.element(field(OUT)).toHaveAccessibleDescription('EUR');
	});

	test('no figure for a field that clears what was entered: the preview keeps it', async () => {
		await show(plan(belowZero));
		await field(OUT_A_MONTH).fill('');
		await waited();
		expect(asked).toEqual([]);
		expect(result()).toBe('An empty field clears what you entered before.');
		await button('Save').click();
		expect(sent[0].fields).toMatchObject({ monthlySpending: '' });
	});

	test('the months stay those of the typed total when the plan counts others', async () => {
		const screen = await show(plan(fourMonths));
		await field('What you spent, 4 months').fill('8000');
		await save(screen, plan(fourMonths, { spendingSource: 'entered', monthlySpending: 2000 }));
		await visit('/goals/setup?step=2', {}, 'popstate');
		await expect.element(field('What you spent, 4 months')).toHaveValue(8000);
		await expect.element(field('Money in, after tax, 4 months')).toHaveValue(13040);
		await waited();
		expect(asked.at(-1)!.settings).toMatchObject({ monthlySpending: 2000 });
	});

	test('the months stay when the saved total is typed again', async () => {
		const screen = await show(plan(notSetUp));
		await field(OUT).fill('30000');
		await save(screen, plan(short, { spendingSource: 'entered', monthlySpending: 2500 }));
		await visit('/goals/setup?step=2', {}, 'popstate');
		await field(OUT).fill('3000');
		await field(OUT).fill('30000');
		await expect.element(field(OUT)).toHaveValue(30000);
		await expect.element(field(IN)).toHaveValue(39120);
	});

	describe('saving', () => {
		test('sends what was typed for a month, and the untouched income as it is', async () => {
			await show(plan(notSetUp, { monthlyIncome: 3260.123456 }));
			await field(GUESS).fill('700');
			await field(OUT).fill('32952.5');
			await button('Save').click();
			expect(sent[0]).toMatchObject({ action: '?/numbers' });
			expect(sent[0].fields).toEqual({
				currency: 'EUR',
				guess: '700',
				monthlyIncome: '3260.123456',
				monthlySpending: '2746.04'
			});
		});

		test('39,120 and 32,952 over 12 months are 3,260 and 2,746', async () => {
			await show(plan(short, { monthlyIncome: 1, monthlySpending: 1 }));
			await field(IN).fill('39120');
			await field(OUT).fill('32952');
			await button('Save').click();
			expect(sent[0].fields).toMatchObject({ monthlyIncome: '3260', monthlySpending: '2746' });
			expect(sent[0].fields).not.toHaveProperty('guess');
		});

		test('says nothing about an income that is not known', async () => {
			await show(plan(empty));
			await button('Save').click();
			expect(sent[0].fields).toEqual({ currency: 'EUR' });
		});

		test('a double press saves once', async () => {
			await show(plan(notSetUp));
			const press = button('Use €514').element() as HTMLButtonElement;
			press.click();
			press.click();
			await tick();
			expect(sent).toHaveLength(1);
		});

		test('a number the browser cannot read, and one below 0, stay here', async () => {
			await show(plan(notSetUp));
			const input = field(IN).element() as HTMLInputElement;
			input.select();
			await userEvent.keyboard('-');
			await field(GUESS).fill('-5');
			await button('Save').click();
			expect(sent).toEqual([]);
			await expect.element(field(GUESS)).toHaveFocus();
			await expect
				.element(field(GUESS))
				.toHaveAccessibleDescription('EUR The amount is out of range');
			await field(GUESS).fill('5');
			await expect.element(field(GUESS)).not.toHaveAttribute('aria-invalid');
			await waited();
			expect(asked).toEqual([]);
		});

		test('goes on to the rest, or to the goals when nothing is left to say', async () => {
			const screen = await show(plan(notSetUp));
			await save(screen, plan(short));
			await expect.element(heading(REST)).toBeVisible();
			await screen.unmount();
			navigation.goto.mockClear();
			await visit('/goals/setup?step=2');
			await save(await show(plan(notSetUp)), noMonth(plan(short)));
			expect(navigation.goto.mock.calls).toEqual([['/goals']]);
		});

		test('a reload in a first walk still goes on, though the plan is set up now', async () => {
			const screen = await show(plan(short), '?step=2');
			await expect.element(page.getByRole('progressbar')).toBeVisible();
			await save(screen, plan(short));
			await expect.element(heading(REST)).toBeVisible();
		});

		test('goes back to the goals for someone who came to correct them', async () => {
			const screen = await show(null, '?step=2&from=goals');
			await screen.again(plan(short));
			await expect.element(page.getByRole('progressbar')).not.toBeInTheDocument();
			await save(screen, plan(short));
			expect(navigation.goto.mock.calls).toEqual([['/goals?notice=Your%20numbers%20are%20saved.']]);
		});

		test('goes on for someone whose first save this is, also from the goals', async () => {
			await save(await show(plan(notSetUp), '?step=2&from=goals'), plan(short));
			await expect.element(heading(REST)).toBeVisible();
		});

		const unsure = 'Could not check that your numbers are saved. It is safe to save them again.';
		const typed = async () => {
			await field(IN).fill('40000');
			const press = button('Save');
			(press.element() as HTMLElement).focus();
			await press.click();
		};
		test('a lost answer keeps the step and what was typed, also when no plan loads', async () => {
			const { again } = await show(plan(notSetUp));
			await typed();
			const data = { problem: unsure, reload: true };
			await sent[0].answer(refused(data), () => again(null, data));
			await expect.element(page.getByText(unsure)).toBeVisible();
			await expect
				.element(page.getByText('The new figures could not be loaded, so these are from before.'))
				.toBeVisible();
			await expect.element(field(IN)).toHaveValue(40000);
			await expect.element(button('Save')).toHaveFocus();
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		test('no answer at all says the same', async () => {
			await show(plan(notSetUp));
			await typed();
			await sent[0].answer({ type: 'error', error: new Error('offline') });
			await expect.element(page.getByText(unsure)).toBeVisible();
			await expect.element(field(IN)).toHaveValue(40000);
		});

		test('a refusal goes with the next change', async () => {
			await show(plan(notSetUp));
			await typed();
			const problem = 'An amount of the plan is out of range';
			await sent[0].answer(refused({ problem }));
			await expect.element(page.getByRole('alert')).toHaveTextContent(problem);
			await field(IN).fill('4000');
			await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		});
	});

	describe('the currency', () => {
		const isIn = (code: string) => `Your plan is in ${code}. That can't be changed here.`;
		const moved = "Your plan is in %@. That can't be changed here.";
		const asks = (code: string) => `What you typed is not converted. Is it in ${code}?`;
		const unsupported = 'This currency is not supported';
		const dollars = () =>
			plan(
				{ ...structuredClone(notSetUp), currency: 'USD', approximate: true },
				{
					monthlyIncome: 3500,
					monthlySpending: 3000,
					amount: 500
				}
			);

		test('is a choice only while nothing is saved', async () => {
			const first = await show(plan(notSetUp));
			await expect.element(field('Currency')).toHaveValue('EUR');
			await first.unmount();
			await show(plan(short));
			await expect.element(field('Currency')).not.toBeInTheDocument();
		});

		test('another one: the server converts its own figures, and what was typed stays', async () => {
			await show(plan(notSetUp));
			await field(GUESS).fill('700');
			await field('Currency').selectOptions('USD');
			await expect.element(field(IN)).toHaveValue(null);
			await waited();
			expect(asked[0].settings).toEqual({ currency: 'USD', guess: 700 });
			await asked[0].answer(dollars());
			await expect.element(field(IN)).toHaveValue(42000);
			await expect.element(field(IN)).toHaveAccessibleDescription(/^USD Taken from the salary/);
			await expect.element(field(GUESS)).toHaveValue(700);
			await button('Use ≈\u00a0$500').click();
			expect(sent[0].fields).toEqual({ currency: 'USD', guess: '700', monthlyIncome: '3500' });
		});

		test('Save before the server answered: the income it would show is not sent', async () => {
			await show(plan(notSetUp));
			await field(GUESS).fill('700');
			await field('Currency').selectOptions('USD');
			await button('Save').click();
			expect(sent[0].fields).toEqual({ currency: 'USD', guess: '700' });
		});

		test('one that the server does not know is refused at its field, before and after saving', async () => {
			await show(plan(notSetUp));
			await field('Currency').selectOptions('USD');
			await waited();
			await asked[0].answer({ problem: unsupported }, 422);
			await expect.element(field('Currency')).toHaveAccessibleDescription(unsupported);
			expect(result()).toBe('');
			await button('Save').click();
			await sent[0].answer(refused({ problem: unsupported }));
			await expect.element(field('Currency')).toHaveFocus();
			await expect.element(field('Currency')).toHaveAccessibleDescription(unsupported);
			expect(page.getByText(unsupported).elements()).toHaveLength(1);
			await field('Currency').selectOptions('EUR');
			await expect.element(field('Currency')).not.toHaveAttribute('aria-invalid');
		});

		test('one that the plan does not take is refused before saving', async () => {
			const { again } = await show(plan(notSetUp));
			await field(IN).fill('40000');
			await field('Currency').selectOptions('USD');
			await waited();
			await asked[0].answer({ problem: 'x' }, 409);
			await expect.element(field('Currency')).toHaveValue('EUR');
			await expect.element(field('Currency')).toHaveAccessibleDescription(isIn('EUR'));
			await expect.element(field(IN)).toHaveValue(40000);
			expect(navigation.retry).toHaveBeenCalledOnce();
			await again(plan(notSetUp));
			await waited();
			// It could be an amount in dollars.
			expect(asked).toHaveLength(1);
			expect(result()).toBe(asks('EUR'));
			await button('Yes, it is in EUR').click();
			expect(sent).toEqual([]);
			await waited();
			expect(asked[1].settings).toEqual({ currency: 'EUR', monthlyIncome: 3333.33 });
			await button('Save').click();
			expect(sent[0].fields).toMatchObject({ currency: 'EUR', monthlyIncome: '3333.33' });
		});

		test('a refusal while saving, when the plan has another one now', async () => {
			const { again } = await show(plan(notSetUp));
			await field(GUESS).fill('700');
			await field(IN).fill('40000');
			await button('Save').click();
			const data = { problem: moved, reload: true };
			await sent[0].answer(refused(data), () => again(dollars(), data));
			await expect.element(field('Currency')).toHaveValue('USD');
			await expect.element(field('Currency')).toHaveAccessibleDescription(isIn('USD'));
			await expect.element(field(IN)).toHaveValue(40000);
			await expect.element(field(IN)).toHaveAccessibleDescription('USD');
			expect(result()).toBe(asks('USD'));
			await expect.element(button('Yes, it is in USD')).toHaveFocus();
			await waited();
			// One of them typed again says nothing about the other.
			await field(IN).fill('44000');
			await waited();
			// Also not in the old one, which was on its way.
			expect(asked).toEqual([]);
			expect(result()).toBe(asks('USD'));
			await field(GUESS).fill('770');
			await expect.element(button('Save')).toBeVisible();
			await waited();
			expect(asked.at(-1)!.settings).toEqual({
				currency: 'USD',
				guess: 770,
				monthlyIncome: 3666.67
			});
		});

		test('a plan that comes back in another one, without a refusal', async () => {
			const { again } = await show(plan(short));
			await field(IN).fill('40000');
			await waited();
			await asked[0].answer(plan(short, { amount: 587 }));
			await again({ ...dollars(), isSetUp: true });
			await waited();
			expect(asked).toHaveLength(1);
			expect(result()).toBe(asks('USD'));
			await button('Yes, it is in USD').click();
			expect(sent).toEqual([]);
		});

		test('a refusal while saving, when the plan does not load', async () => {
			const { again } = await show(plan(notSetUp));
			await field(IN).fill('40000');
			await button('Save').click();
			const data = { problem: moved, reload: true };
			await sent[0].answer(refused(data), () => again(null, data));
			await expect.element(field('Currency')).toHaveAccessibleDescription('Your plan changed.');
			await expect.element(field(IN)).toHaveValue(40000);
			await expect.element(button('Save')).toHaveFocus();
		});

		test('no figure of before beside what was typed, and it does not ask again by itself', async () => {
			const { again } = await show(plan(short));
			await field(IN).fill('40000');
			await waited();
			await asked[0].answer({ problem: 'x' }, 409);
			await again(null);
			await expect.element(page.getByText('Your plan changed.')).toBeVisible();
			expect(result()).toBe('');
			await expect.element(button('Save')).toBeVisible();
			await waited();
			expect(asked).toHaveLength(1);
		});
	});

	test('a session that is over can sign in again, and comes back to this address', async () => {
		await show(plan(short), '?step=2&from=goals');
		await field(IN).fill('1');
		await waited();
		await asked[0].answer({ problem: 'x' }, 401);
		expect(result()).toContain('Your session expired. Sign in and try again.');
		await expect
			.element(link('Sign in'))
			.toHaveAttribute('href', '/login?next=%2Fgoals%2Fsetup%3Fstep%3D2%26from%3Dgoals');
	});
});

describe('the rest', () => {
	const SAYS =
		'A normal month seems to leave €764, but over a year you keep €514. Yearly costs usually explain it.';
	const matches = () => {
		const p = plan(short, { amount: 764 });
		p.typicalMonth!.gap = 0;
		return p;
	};
	const costs = page.getByRole('region', { name: 'Costs that come once a year' });

	test('a typical month and the yearly costs, and then the plan', async () => {
		const { text } = await show(plan(short), '?step=3');
		expect(text()).toContain(SAYS);
		// Said once.
		expect(text().split('A normal month').length).toBe(2);
		expect(text()).toContain('Fundamentals €1,746');
		expect(text()).toContain('Really left €514');
		await expect.element(costs).toHaveTextContent('Car insurance, March');
		await expect.element(costs).toHaveTextContent('€1,300 a year not found yet');
		await expect.element(link('See my plan')).toHaveAttribute('href', '/goals');
	});

	test.each([0, 4, 12])(
		'is skipped with entered spending, which has the yearly costs in it: %i months in the log',
		async (months) => {
			const p = plan(short, { spendingSource: 'entered' });
			p.realNumber.monthsUsed.length = months;
			const screen = await show(p, '?step=3');
			await expect.element(heading(HAVE)).toBeVisible();
			await save(screen, p);
			expect(navigation.goto.mock.calls).toEqual([['/goals']]);
		}
	);

	test.each([
		[
			'few months say nothing about a year',
			plan(fourMonths),
			'A normal month seems to leave €764.'
		],
		['a year that keeps as much', matches(), 'A normal month matches the year.'],
		[
			'a year below zero',
			plan(short, { amount: -50 }),
			"A normal month seems to leave €764. Costs that don't come every month come to €814."
		],
		[
			'another income than in the budget',
			plan(belowZero, { spendingSource: 'recorded' }),
			'Your budget counts on €3,260 a month.'
		]
	])('%s', async (_name, p, says) => {
		const { text } = await show(p, '?step=3');
		expect(text()).toContain('A typical month');
		expect(text()).not.toContain('over a year you keep');
		expect(text()).toContain(says);
	});

	test('without a typical month there are only the costs', async () => {
		const { text } = await show(noMonth(plan(fourMonths)), '?step=3');
		await expect.element(costs).toBeVisible();
		expect(text()).not.toContain('typical month');
	});

	test('a cost whose answer is lost keeps its warning when no plan loads', async () => {
		const { again } = await show(plan(short), '?step=3');
		await button('Add a yearly cost').click();
		await field('Name').fill('Tyres');
		await button('Save').click();
		expect(sent[0]).toMatchObject({ action: '?/saveCost', fields: { name: 'Tyres' } });
		const problem =
			'Could not check that the cost is saved. Look at the list before you try again.';
		const data = { problem, reload: true };
		await sent[0].answer(refused(data), () => again(null, data));
		await expect.element(costs.getByRole('alert')).toHaveTextContent(problem);
		await expect.element(field('Name')).toHaveValue('Tyres');
		await expect.element(costs).toHaveTextContent('This list is from before.');
		expect(page.getByText(problem).elements()).toHaveLength(1);
		await expect.element(button('Save')).toHaveFocus();
	});
});

/** The goal of the short plan as another one. */
const goalRow = (change: Partial<MoneyPlanGoal>): MoneyPlanGoal => ({
	...structuredClone(short.goals[0] as MoneyPlanGoal),
	...change
});
const row = (id: string, name: string, change: Partial<MoneyPlanGoal> = {}) =>
	goalRow({ id, name, ...change });
const withGoals = (p: MoneyPlan, ...goals: MoneyPlanGoal[]): MoneyPlan => ({
	...p,
	isSetUp: true,
	goals: [...p.goals, ...goals]
});
/** What is on the screen: a form that was left stays in the page, hidden. */
const here = () => page.elementLocator(document.querySelector('.step:not([hidden])')!);
const seen = () => words(document.querySelector('.step:not([hidden])'));
const press = async (name: string) => {
	await here().getByRole('button', { name, exact: true }).click();
	await settled();
};
const inHere = (name: string) => here().getByLabelText(name, { exact: true });
const title = () => words(document.querySelector('h1'));
const focused = () => words(document.activeElement);
const savedGoal = { type: 'success', status: 200 };
const lastSent = () => sent.at(-1)!;
const back = async (to: string) => visit(`/goals/setup${to}`, {}, 'popstate');

describe('what do you want', () => {
	const want = (p: MoneyPlan, more: object = {}) => show(p, '', more);
	const list = () =>
		[...document.querySelectorAll('.step ul[aria-label=Goals] li')].map((li) => words(li));

	test('the goals in their order, with their page', async () => {
		await want(plan(short));
		expect(list()[0]).toMatch(/^Summer in Japan First/);
		expect(list()[1]).toMatch(/^New kitchen Second/);
		await expect
			.element(link('Edit: New kitchen'))
			.toHaveAttribute('href', `/goals/${short.goals[1].id}`);
		await expect.element(button('Make active: Electric car')).toBeVisible();
	});

	test('no order for a finished goal, and with side by side', async () => {
		const p = plan(short);
		p.goals.push(row('d', 'Boat', { complete: true }), row('e', 'Car'));
		const screen = await want(p);
		expect(list().map((text) => text.replace(/ (Park|Edit).*/, ''))).toEqual([
			'Summer in Japan First',
			'New kitchen Second',
			'Boat Done',
			'Car Third'
		]);
		await screen.unmount();
		await want(plan(sideBySide));
		expect(list().join(' ')).not.toMatch(/First|Second/);
	});

	test('no order when another kind of goal gets its amount first', async () => {
		const p = plan(short);
		const interest = stored(p).map((goal, i) => ({
			...goal,
			expectedAnnualReturn: i === 1 ? 0.02 : 0
		}));
		const screens = [
			await want(plan(debts)),
			await want({ ...p, goals: [p.goals[0], { ...p.goals[1], kind: 'invest' }] }),
			await want(p, { goals: interest })
		];
		for (const screen of screens) expect(screen.text()).not.toMatch(/First\b|Second\b/);
	});

	test('a goal that the plan cannot count is one too, with the reason', async () => {
		await want(plan(leftOut));
		expect(list()[1]).toMatch(/^New York Not counted, because there is no exchange rate\./);
		await expect.element(button('Park: New York')).toBeVisible();
	});

	test.each([
		[1, 'Free includes 1 active goal. The rest can wait, parked.'],
		[2, 'Free includes 2 active goals. The rest can wait, parked.'],
		[5, 'Free includes 5 active goals. The rest can wait, parked.'],
		[null, 'Pick what you want now. The rest can wait, parked.']
	])('with a limit of %s', async (activeGoalLimit, says) => {
		const { text } = await want(plan(short), { activeGoalLimit });
		expect(text()).toContain(says);
		expect(text()).not.toMatch(/\btwo\b/i);
	});

	test('names are added and removed here, and nothing is sent', async () => {
		await want(plan(empty));
		expect(list()).toEqual([]);
		await inHere('New goal').fill('  Boat ');
		await press('Add');
		await expect.element(inHere('New goal')).toHaveValue('');
		const says = (text: string) => page.getByText(text).element();
		expect(says('Boat is added.').closest('[role=status]')).not.toBeNull();
		await press('Add');
		await expect.element(inHere('New goal')).toHaveFocus();
		await expect.element(inHere('New goal')).toHaveAccessibleDescription('Enter a name.');
		await inHere('New goal').fill('Piano');
		await expect.element(inHere('New goal')).not.toHaveAccessibleDescription();
		await expect.element(inHere('New goal')).toHaveAttribute('maxlength', '80');
		await userEvent.keyboard('{Enter}');
		await tick();
		await expect.element(page.getByText('Piano is added.')).toBeInTheDocument();
		expect(list()).toEqual(['Boat Remove', 'Piano Remove']);
		await press('Remove: Boat');
		await expect.element(page.getByText('Piano is added.')).toBeInTheDocument();
		expect(list()).toEqual(['Piano Remove']);
		expect(focused()).toBe('Piano Remove');
		await press('Remove: Piano');
		await expect.element(inHere('New goal')).toHaveFocus();
		await expect.element(page.getByText('Piano is added.')).not.toBeInTheDocument();
		expect(sent).toEqual([]);
	});

	test('the same name twice is announced twice', async () => {
		await want(plan(empty));
		const add = async () => {
			await inHere('New goal').fill('Boat');
			await press('Add');
			await settled();
			return page.getByText('Boat is added.').element();
		};
		const first = await add();
		const region = first.closest('[role=status]');
		const second = await add();
		// A screen reader hears what is new in the region.
		expect(first.isConnected).toBe(false);
		expect(second.closest('[role=status]')).toBe(region);
		await here().getByRole('button', { name: 'Remove: Boat' }).first().click();
		expect(second.isConnected, 'that was the other one').toBe(true);
		await press('Remove: Boat');
		expect(second.isConnected).toBe(false);
	});

	test('a name that was typed and not added goes along', async () => {
		await want(plan(empty));
		await inHere('New goal').fill('Boat');
		await press('Continue');
		await expect.element(heading(HAVE)).toHaveFocus();
		await back('');
		expect(list()).toEqual(['Boat Remove']);
	});

	test('an emergency fund and a debt are offered once', async () => {
		await want(plan(empty));
		expect(seen()).toContain('Three months of costs saved?');
		await press('Add emergency fund');
		expect(list()).toEqual(['Emergency fund Remove']);
		expect(focused()).toBe('Emergency fund Remove');
		await expect.element(button('Add emergency fund')).not.toBeInTheDocument();
		expect(seen()).not.toContain('Three months of costs saved?');
		await press('Add a debt');
		expect(list()).toEqual(['Emergency fund Remove', 'A debt Remove']);
		await expect.element(button('Add a debt')).not.toBeInTheDocument();
		await press('Remove: Emergency fund');
		await expect.element(button('Add emergency fund')).toBeVisible();
	});

	test('no emergency fund to someone who has one, also when it is parked', async () => {
		const p = plan(short);
		const goals = stored(p);
		goals[2].goalType = 'emergency_fund';
		await want(p, { goals });
		await expect.element(button('Add a debt')).toBeVisible();
		await expect.element(button('Add emergency fund')).not.toBeInTheDocument();
	});

	const pick = ({ id, name }: { id: string; name: string }) => ({ id, name });
	const CAR = short.parked.find((goal) => goal.name === 'Electric car')!;
	test('a goal can be parked, and made active, once for two presses', async () => {
		const screen = await want(plan(short));
		const park = button('Park: Summer in Japan').element() as HTMLElement;
		park.click();
		park.click();
		await tick();
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({
			action: '?/status',
			fields: { goalId: short.goals[0].id, status: 'paused' }
		});
		const p = plan(short);
		p.goals.shift();
		await sent[0].answer({ ...savedGoal, data: { done: 'The goal is parked.' } }, () =>
			screen.again(p)
		);
		await settled();
		expect(focused()).toBe('The goal is parked.');
		await press('Make active: Electric car');
		expect(sent[1].fields).toEqual({ goalId: CAR.id, status: 'active' });
		expect(seen()).not.toContain('The goal is parked.');
	});

	test('no room for another active goal is said here', async () => {
		const { again } = await want(plan(short));
		await press('Make active: Electric car');
		const data = { problem: 'Free includes 2 active goals. Park one, or see Pro.' };
		await sent[0].answer(refused(data), () => again(plan(short), data));
		expect(page.getByText(data.problem).elements()).toHaveLength(1);
		await expect.element(here().getByRole('alert')).toHaveTextContent(data.problem);
	});

	test.each([
		['Park: Summer in Japan', 'Make active: Summer in Japan'],
		['Make active: Electric car', 'Park: Electric car']
	])('without an answer, and done all the same: %s', async (first, then) => {
		const { again } = await want(plan(short));
		await press(first);
		const data = { problem: 'Could not check that the goal changed. It is safe to try again.' };
		const p = plan(short);
		if (first.startsWith('Park')) p.parked.push({ ...p.parked[0], ...pick(p.goals.shift()!) });
		else
			p.goals.push({
				...p.goals[0],
				...pick(
					p.parked.splice(
						p.parked.findIndex((g) => g.id === CAR.id),
						1
					)[0]
				)
			});
		await sent[0].answer({ type: 'failure', status: 502, data }, () => again(p, data));
		await settled();
		await expect.element(button(then)).toBeVisible();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(seen()).not.toContain(data.problem);
	});

	test('without an answer pressing again is safe', async () => {
		await want(plan(short));
		await press('Park: Summer in Japan');
		await sent[0].answer({ type: 'error', error: new Error('offline') });
		await expect
			.element(here().getByRole('alert'))
			.toHaveTextContent(/^Could not check that the goal changed\. It is safe to try again\.$/);
		await press('Park: Summer in Japan');
		expect(sent).toHaveLength(2);
	});

	test.each([
		['Boat', true],
		['Verão no Japão com a família toda', false]
	])('on a phone the name %s has room beside the actions: %s', async (name, beside) => {
		await page.viewport(390, 844);
		app.page.data.locale = 'pt-PT';
		const p = plan(short);
		p.goals[0].name = name;
		await want(p);
		const first = document.querySelector('.step ul[aria-label=Objetivos] li')!;
		const box = (selector: string) => first.querySelector(selector)!.getBoundingClientRect();
		expect(box('strong').height).toBeLessThan(30);
		expect(box('a').top < box('strong').bottom).toBe(beside);
		expect(box('a').right).toBeLessThanOrEqual(first.getBoundingClientRect().right);
		// Remove is at the same side.
		await inHere('Novo objetivo').fill(name);
		await press('Adicionar');
		const remove = button(`Remover: ${name}`).element().getBoundingClientRect();
		expect(Math.round(remove.right)).toBe(Math.round(box('a').right));
	});

	test('a refusal stays when no plan loads', async () => {
		const { again, text } = await want(plan(short));
		await inHere('New goal').fill('Boat');
		await press('Add');
		const press1 = button('Make active: Electric car');
		(press1.element() as HTMLElement).focus();
		await press1.click();
		const data = { problem: 'Your plan changed. Here are the new figures.', reload: true };
		await sent[0].answer(refused(data), () => again(null, data));
		await expect.element(here().getByRole('alert')).toHaveTextContent(/^Your plan changed\.$/);
		await expect.element(press1).toHaveFocus();
		expect(text()).toContain('The new figures could not be loaded, so these are from before.');
		expect(list().at(-1)).toBe('Boat Remove');
	});
});

test('the next step starts at its top', async () => {
	const { container } = await show(plan(short), '');
	const scroller = document.createElement('main');
	scroller.style.cssText = 'height: 400px; padding-top: 200px; overflow: auto';
	container.replaceWith(scroller);
	scroller.appendChild(container);
	scroller.scrollTop = 1000;
	expect(scroller.scrollTop).toBeGreaterThan(200);
	await press('Continue');
	await expect.element(heading(HAVE)).toHaveFocus();
	expect(scroller.scrollTop).toBe(0);
	scroller.replaceWith(container);
});

const DEBT = debts.goals[1] as MoneyPlanGoal;
/** Adds names in step 1 and goes on to step 4, with `next` as the plan after step 2. */
async function toLastStep(
	next: MoneyPlan,
	add: () => Promise<void>,
	first = plan(empty),
	more = {}
) {
	const screen = await show(first, '', more);
	await add();
	await press('Continue');
	await save(screen, next);
	if (seen().startsWith(REST)) await press('Continue');
	return screen;
}
const wish = (text: string) => async () => {
	await inHere('New goal').fill(text);
	await press('Add');
};
const each =
	(...adds: (() => Promise<void>)[]) =>
	async () => {
		for (const add of adds) await add();
	};
const fund = () => press('Add emergency fund');
const debt = () => press('Add a debt');
const entered = () =>
	plan(empty, {
		incomeSource: 'entered',
		monthlyIncome: 3260,
		spendingSource: 'entered',
		monthlySpending: 2746,
		amount: 514
	});
const setUp = () => ({ ...entered(), isSetUp: true, needs: [] }) as MoneyPlan;
/** The server saved the goal of the form, and the page has the plan with it. */
async function goalIsSaved(
	screen: { again: (p: MoneyPlan | null, form?: unknown, change?: object) => Promise<void> },
	id: string,
	p: MoneyPlan | null,
	{ done = 'The goal is saved.', change = {} } = {}
) {
	await lastSent().answer({ ...savedGoal, data: { done, id, name: lastSent().fields.name } }, () =>
		screen.again(p, null, change)
	);
	await settled();
}

async function afterSaving(p: MoneyPlan | null, how = {}) {
	const screen = await toLastStep(setUp(), wish('Boat'));
	await inHere('Price').fill('5000');
	await press('Add this goal');
	await goalIsSaved(screen, 'A', p, how);
	return seen().replace(' See my plan', '');
}
const withParked = () => ({
	...setUp(),
	parked: [{ ...short.parked[0], id: 'A', name: 'Boat' }] as MoneyPlan['parked']
});

describe('what will it cost', () => {
	test('someone without goals names one, and ends at the goals', async () => {
		const screen = await toLastStep(setUp(), wish('Summer in Japan'));
		await expect.element(heading(COST)).toHaveFocus();
		await expect
			.element(page.getByRole('progressbar'))
			.toHaveAttribute('aria-valuetext', 'Step 4 of 4');
		expect(title()).toBe('Summer in Japan');
		expect(seen()).toContain('A guess is fine. You can change it any time.');
		expect(document.querySelector('header')).not.toHaveTextContent(/of 1/);
		await expect.element(inHere('Name')).toHaveValue('Summer in Japan');
		await expect.element(inHere('By')).toHaveValue('2027-12-31');
		await inHere('Price').fill('5000');
		await press('Add this goal');
		expect(lastSent()).toMatchObject({
			action: '?/create',
			fields: {
				name: 'Summer in Japan',
				targetAmount: '5000',
				baseCurrency: 'EUR',
				kind: 'savings'
			}
		});
		await goalIsSaved(screen, 'A', withGoals(setUp(), row('A', 'Summer in Japan')));
		await expect.element(heading('The goal is saved.')).toHaveFocus();
		expect(seen()).toBe(
			'The goal is saved. This goal needs €417 a month for 12 months See my plan'
		);
		await expect.element(link('See my plan')).toHaveAttribute('href', '/goals');
	});

	test('three names, one an emergency fund and one a debt, each with its own form', async () => {
		const screen = await toLastStep(setUp(), each(wish('Boat'), fund, debt));
		const count = () => words(document.querySelector('header .count'));
		expect([title(), count()]).toEqual(['Boat', '1 of 3']);
		await expect.element(heading(COST)).toHaveAccessibleDescription('Boat 1 of 3');
		await inHere('Price').fill('5000');
		await press('Add this goal');
		const first = withGoals(setUp(), row('A', 'Boat', { monthsLeft: 1 }));
		await goalIsSaved(screen, 'A', first);
		expect(seen()).toContain('€417 a month for 1 month');
		await press('Continue');

		await expect.element(heading(COST)).toHaveFocus();
		expect([title(), count()]).toEqual(['Emergency fund', '2 of 3']);
		await expect.element(inHere('Price')).toHaveValue(8238);
		await expect
			.element(inHere('Price'))
			.toHaveAccessibleDescription('EUR Three months of what you spend.');
		await press('Add this goal');
		expect(lastSent().fields).toMatchObject({
			goalType: 'emergency_fund',
			name: 'Emergency fund',
			targetAmount: '8238'
		});
		const second = withGoals(first, row('B', 'Emergency fund', { monthlyNeed: 686.5 }));
		await goalIsSaved(screen, 'B', second);
		expect(seen()).toContain('This goal needs €687 a month for 12 months');
		await press('Continue');

		await expect.element(heading(OWE)).toHaveFocus();
		expect([title(), count()]).toEqual(['A debt', '3 of 3']);
		expect(seen()).toContain('Norviq adds the interest, so the date is realistic.');
		await expect.element(inHere('Name')).toHaveValue('');
		await inHere('Name').fill('Credit card');
		await inHere('Balance').fill('2400');
		await inHere('Interest, a year').fill('18');
		await inHere('Smallest payment allowed').fill('60');
		await press('Add this debt');
		expect(lastSent().fields).toMatchObject({ kind: 'debt', name: 'Credit card' });
		await goalIsSaved(screen, 'c', withGoals(second, { ...DEBT, id: 'C' }));
		expect(title()).toBe('Credit card');
		expect(seen()).toMatch(
			/^The goal is saved\. Pay each month €220 for 12 months That is €160 on top of the €60 you already pay\. Interest: €\d+\. With only the smallest payment it takes about \d years and costs about €[\d,]+ in interest\. See my plan$/
		);
		expect(navigation.goto.mock.calls.map(([to]) => to)).toEqual([
			'/goals/setup?step=2',
			'/goals/setup?step=4',
			'/goals/setup?step=4&goal=2',
			'/goals/setup?step=4&goal=3'
		]);
	});

	test('one can be skipped, and is there when the reader comes back', async () => {
		await toLastStep(setUp(), each(wish('Boat'), wish('Piano')));
		await inHere('Price').fill('900');
		await press('Skip this one');
		expect(title()).toBe('Piano');
		await expect.element(inHere('Price')).toHaveValue(null);
		await back('?step=4');
		expect(title()).toBe('Boat');
		await expect.element(inHere('Price')).toHaveValue(900);
		await visit('/goals/setup?step=4&goal=2');
		await press('Skip this one');
		expect(navigation.goto).toHaveBeenLastCalledWith('/goals');
		expect(sent.map(({ action }) => action)).toEqual(['?/numbers']);
	});

	test('a double click acts on one goal only', async () => {
		await toLastStep(setUp(), each(wish('Boat'), wish('Piano')));
		const skip = here().getByRole('button', { name: 'Skip this one' }).element();
		skip.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
		await settled();
		expect(title()).toBe('Piano');
		here()
			.getByRole('button', { name: 'Skip this one' })
			.element()
			.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
		await settled();
		expect(title()).toBe('Piano');
	});

	test('a double press adds one goal', async () => {
		await toLastStep(setUp(), wish('Boat'));
		const add = here().getByRole('button', { name: 'Add this goal' }).element() as HTMLElement;
		add.click();
		add.click();
		await tick();
		expect(sent.filter(({ action }) => action === '?/create')).toHaveLength(1);
	});

	test('what was typed is there after Back to the numbers, and the fund follows them', async () => {
		const screen = await toLastStep(setUp(), each(wish('Boat'), fund));
		await inHere('Price').fill('5000');
		await press('Skip this one');
		await expect.element(inHere('Price')).toHaveValue(8238);
		await back('?step=2');
		await expect.element(heading(HAVE)).toHaveFocus();
		await save(screen, {
			...setUp(),
			realNumber: { ...setUp().realNumber, monthlySpending: 2000 }
		});
		expect(title()).toBe('Boat');
		await expect.element(inHere('Price')).toHaveValue(5000);
		await press('Skip this one');
		await expect.element(inHere('Price')).toHaveValue(6000);
	});

	test('a goal that is saved shows its result after Back, never its form', async () => {
		const screen = await toLastStep(setUp(), each(wish('Boat'), wish('Piano')));
		await inHere('Price').fill('5000');
		await press('Add this goal');
		const p = withGoals(setUp(), row('A', 'Boat'));
		await goalIsSaved(screen, 'A', p);
		await press('Continue');
		await back('?step=4');
		expect(seen()).toBe('The goal is saved. This goal needs €417 a month for 12 months Continue');
		await screen.again(p);
		await expect.element(inHere('Price')).not.toBeInTheDocument();
		await back('');
		const goals = [...document.querySelectorAll('.step ul[aria-label=Goals] li')].map(words);
		expect(goals.map((text) => text.replace(/ Park.*/, ''))).toEqual([
			'Boat First',
			'Piano Remove'
		]);
	});

	test('a saved goal is in the first step before the plan has it', async () => {
		const screen = await toLastStep(setUp(), each(debt, wish('Piano')));
		await inHere('Name').fill('Credit card');
		await inHere('Balance').fill('2400');
		await press('Add this debt');
		await goalIsSaved(screen, 'A', null);
		expect(title()).toBe('Credit card');
		await back('');
		const list = () =>
			[...document.querySelectorAll('.step ul[aria-label=Goals] li')].map((li) => words(li));
		expect(list()).toEqual(['Credit card The goal is saved.', 'Piano Remove']);
		await press('Continue');
		await back('?step=4');
		expect(seen()).toMatch(/^The goal is saved\./);
		await back('');
		await screen.again(withGoals(setUp(), row('A', 'Credit card')));
		expect(list().map((text) => text.replace(/ (Park|First).*/, ''))).toEqual([
			'Credit card',
			'Piano Remove'
		]);
		expect(sent.filter(({ action }) => action === '?/create')).toHaveLength(1);
	});

	describe('Back', () => {
		test('goes to the goal before, and from the first one to the last step shown', async () => {
			await toLastStep(setUp(), each(wish('Boat'), wish('Piano')));
			await visit('/goals/setup?step=4&goal=2');
			await button('Back').click();
			expect(title()).toBe('Boat');
			await button('Back').click();
			// There is no step 3 with entered spending.
			await expect.element(heading(HAVE)).toHaveFocus();
			await button('Back').click();
			await expect.element(heading(WANT)).toHaveFocus();
			await expect.element(button('Back')).not.toBeInTheDocument();
			expect(navigation.goto.mock.calls.slice(-3)).toEqual([
				['/goals/setup?step=4&goal=1', { replaceState: true }],
				['/goals/setup?step=2', { replaceState: true }],
				['/goals/setup?step=1', { replaceState: true }]
			]);
		});

		test('goes to step 3 when that is shown', async () => {
			await toLastStep(plan(short), wish('Boat'), plan(notSetUp));
			await visit('/goals/setup?step=4');
			await button('Back').click();
			await expect.element(heading(REST)).toHaveFocus();
		});
	});

	describe('nothing to ask', () => {
		test('step 3 ends at the goals', async () => {
			await show(plan(short), '?step=3');
			await expect.element(link('See my plan')).toHaveAttribute('href', '/goals');
			await expect.element(button('Continue')).not.toBeInTheDocument();
		});

		test.each([
			['the rest', plan(short), REST],
			['the numbers', setUp(), HAVE]
		])('after a reload of step 4 without names there is %s', async (_name, p, shown) => {
			await show(p, '?step=4');
			await expect.element(heading(shown)).toBeVisible();
		});

		test('without names the walk ends after the numbers', async () => {
			const screen = await toLastStep(setUp(), async () => {});
			expect(navigation.goto).toHaveBeenLastCalledWith('/goals');
			await screen.unmount();
		});
	});

	describe('the figures', () => {
		test('of a parked goal say that it is parked', async () => {
			expect(await afterSaving(withParked(), { done: 'The goal is saved as parked.' })).toBe(
				'The goal is saved as parked. Parked goals cost nothing until you make them active.'
			);
		});

		test.each([
			['no_exchange_rate', 'Not counted, because there is no exchange rate.'],
			['no_price', 'Not counted, because no holding has a price.'],
			['amount_too_large', 'Not counted, because an amount is too large.']
		] as const)('of a goal that is not counted: %s', async (reason, says) => {
			const p = { ...setUp(), leftOut: [{ id: 'A', name: 'Boat', reason }] };
			expect(await afterSaving(p)).toBe(`The goal is saved. ${says}`);
		});

		test('are not there when the plan does not load', async () => {
			expect(await afterSaving(null)).toBe('The goal is saved.');
			await expect.element(page.getByText('The new figures could not be loaded.')).toBeVisible();
			expect(document.body.textContent).not.toContain('so these are from before.');
			await button('Try again').click();
			expect(navigation.retry).toHaveBeenCalled();
		});

		test('of a parked goal when the plan does not load', async () => {
			const done = 'Free includes 2 active goals. This one is saved as parked.';
			expect(await afterSaving(null, { done })).toBe('The goal is saved as parked.');
		});

		test('of invested money are an estimate', async () => {
			const p = withGoals(setUp(), row('A', 'Boat', { kind: 'invest', isEstimate: true }));
			expect(await afterSaving(p)).toBe(
				'The goal is saved. This goal needs €417 a month for 12 months, estimate'
			);
		});

		test('of a goal that has enough', async () => {
			const p = withGoals(setUp(), row('A', 'Boat', { complete: true, monthlyNeed: 0 }));
			expect(await afterSaving(p)).toBe(
				'The goal is saved. You already have enough for this goal.'
			);
		});

		test('carry ≈ when they are converted', async () => {
			const p = withGoals(setUp(), row('A', 'Boat', { currency: 'USD' }));
			expect(await afterSaving(p)).toContain('This goal needs ≈ €417 a month');
		});
	});

	describe('the free limit', () => {
		test.each([1, 2, 5])('of %s is asked again after each goal', async (limit) => {
			const screen = await toLastStep(setUp(), each(wish('Boat'), wish('Piano')));
			await inHere('Price').fill('5000');
			await press('Add this goal');
			expect(lastSent().fields).toMatchObject({ status: 'active' });
			await goalIsSaved(screen, 'A', withGoals(setUp(), row('A', 'Boat')), {
				change: { parkedLimit: limit }
			});
			await press('Continue');
			expect(seen()).toContain(
				`Free includes ${limit} active goal${limit === 1 ? '' : 's'}. This one is saved as parked.`
			);
			await inHere('Price').fill('900');
			await press('Add this goal');
			expect(lastSent().fields).toMatchObject({ name: 'Piano', status: 'paused' });
		});

		test('that the server finds: the goal can be saved as parked', async () => {
			const { again } = await toLastStep(setUp(), wish('Boat'));
			await inHere('Price').fill('900');
			await press('Add this goal');
			const data = {
				problem: 'Free includes 2 active goals. You can save this one as parked.'
			};
			await lastSent().answer(refused(data), () => again(setUp(), data));
			await expect.element(here().getByRole('alert')).toHaveTextContent(data.problem);
			await press('Save it as parked');
			expect(lastSent().fields).toMatchObject({ name: 'Boat', status: 'paused' });
		});
	});

	describe('a lost answer', () => {
		const lost = 'Could not check that the goal is saved. Look at your goals before you try again.';
		test.each([
			['a plan', setUp()],
			['no plan', null]
		])(
			'with %s after it: a warning, no second goal, and the goal can be skipped',
			async (_n, p) => {
				const { again } = await toLastStep(setUp(), each(wish('Boat'), wish('Piano')));
				await inHere('Price').fill('900');
				await press('Add this goal');
				const data = { problem: lost };
				await lastSent().answer(refused(data), () => again(p, data));
				await settled();
				await expect.element(here().getByRole('alert')).toHaveTextContent(lost);
				expect(page.getByText(lost).elements()).toHaveLength(1);
				await expect.element(button('Add this goal')).toHaveFocus();
				await expect.element(inHere('Price')).toHaveValue(900);
				await press('Skip this one');
				expect(title()).toBe('Piano');
				await back('?step=2');
				await back('?step=4');
				await expect.element(here().getByRole('alert')).toHaveTextContent(lost);
				expect(sent.filter(({ action }) => action === '?/create')).toHaveLength(1);
			}
		);
	});

	describe('where the money of a goal from before lives', () => {
		const old = () => plan(notSetUp);
		const [JAPAN] = notSetUp.goals;
		const next = () => ({ ...old(), isSetUp: true });
		const invested = (p: MoneyPlan) => ({ goals: stored(p, 'invest') });
		const pick = (choice: string) => here().getByText(choice, { exact: true }).click();
		async function ask(first = old(), goals = stored(first, 'invest')) {
			const screen = await show(first, '', { goals });
			await press('Continue');
			document.querySelector<HTMLElement>('form [data-nq-btn=primary]')!.click();
			await tick();
			await lastSent().answer(success(next()), () => screen.again(next(), null, { goals }));
			await tick();
			await press('Continue');
			sent.length = 0;
			return screen;
		}

		test('is asked for each invested goal, and as it is sends nothing', async () => {
			await ask();
			await expect.element(heading(PLACE)).toHaveFocus();
			expect([title(), words(document.querySelector('header .count'))]).toEqual([
				'Summer in Japan',
				'1 of 2'
			]);
			await expect.element(page.getByRole('radio', { name: 'Invested, as it is' })).toBeChecked();
			expect(seen()).not.toContain('How much is saved today?');
			await press('Continue');
			expect(title()).toBe('New kitchen');
			await press('See my plan');
			expect(navigation.goto).toHaveBeenLastCalledWith('/goals');
			expect(sent).toEqual([]);
		});

		test('one that is savings after all says how much is there today', async () => {
			const screen = await ask();
			await pick('Savings');
			await inHere('How much is saved today?').fill('900');
			await press('Save');
			expect(sent).toHaveLength(1);
			expect(sent[0]).toMatchObject({ action: '?/toSavings' });
			expect(sent[0].fields).toEqual({
				goalId: JAPAN.id,
				startedAs: 'invest',
				startedIn: 'EUR',
				place: 'savings',
				startingCapital: '900'
			});
			const goals = stored(next(), 'invest');
			goals[0].kind = 'savings';
			await sent[0].answer({ ...savedGoal, data: { done: 'The goal is saved.' } }, () =>
				screen.again(next(), null, { goals })
			);
			await settled();
			await expect.element(heading('The goal is saved.')).toHaveFocus();
			expect(seen()).toContain('This goal needs €417 a month for 12 months');
			await press('Continue');
			expect(title()).toBe('New kitchen');
			await back('?step=4');
			expect(seen()).toContain('The goal is saved.');
		});

		test('a date that has passed needs a new one', async () => {
			const goals = stored(old(), 'invest');
			goals[0].targetDate = '2026-11-30T00:00:00Z';
			const { again } = await ask(old(), goals);
			expect(seen()).not.toContain('has passed');
			await pick('Savings');
			await expect
				.element(inHere('By'))
				.toHaveAccessibleDescription("This goal's date has passed. Choose a new date first.");
			await expect.element(inHere('By')).toHaveValue('2026-11-30');
			await inHere('How much is saved today?').fill('0');
			await inHere('By').fill('2027-12-31');
			// The page loads again.
			await again(next(), null, { goals: structuredClone(goals) });
			await expect.element(inHere('By')).toHaveValue('2027-12-31');
			await press('Save');
			expect(sent[0].fields).toMatchObject({ targetDate: '2027-12-31', startingCapital: '0' });
		});

		test('a date that passed since then is asked for', async () => {
			await ask();
			await pick('Savings');
			await inHere('How much is saved today?').fill('5');
			await press('Save');
			await sent[0].answer(refused({ problem: 'Target date must be in the future' }));
			await settled();
			await expect.element(inHere('By')).toHaveFocus();
			await inHere('By').fill('2028-01-01');
			await expect.element(here().getByRole('alert')).not.toBeInTheDocument();
			await expect.element(inHere('By')).toBeVisible();
		});

		test('an amount is needed, one the browser can read', async () => {
			await ask();
			await pick('Savings');
			const input = inHere('How much is saved today?');
			await input.click();
			await userEvent.keyboard('-');
			await press('Save');
			expect(sent).toEqual([]);
			await expect
				.element(input)
				.toHaveAccessibleDescription(
					'EUR Could not read this number. Use digits, and a point for decimals.'
				);
			await expect.element(input).toHaveFocus();
			await input.fill('');
			await press('Save');
			await sent[0].answer(refused({ problem: 'Enter an amount, or 0.' }));
			await settled();
			await expect.element(input).toHaveFocus();
			await expect.element(input).toHaveAccessibleDescription('EUR Enter an amount, or 0.');
		});

		test('Enter with "Invested, as it is" goes on and sends nothing', async () => {
			await ask();
			(page.getByRole('radio', { name: 'Invested, as it is' }).element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await settled();
			expect(title()).toBe('New kitchen');
			expect(sent).toEqual([]);
		});

		const unsure = {
			problem: 'Could not check that the goal is saved. It is safe to save it again.',
			reload: true
		};
		const changed = {
			problem: 'This goal changed in the meantime. Here is what it is now.',
			reload: true
		};
		/** The goals as stored, the first one with a change. */
		const now = (change: object) => {
			const goals = stored(next(), 'invest');
			Object.assign(goals[0], change);
			return { goals };
		};
		async function saveAsSavings(amount = '900') {
			const screen = await ask();
			await pick('Savings');
			await inHere('How much is saved today?').fill(amount);
			await press('Save');
			return screen;
		}
		const invest = () => page.getByRole('radio', { name: 'Invested, as it is' });

		describe('a lost answer', () => {
			test('that was saved: it is savings now, and nothing offers it as invested', async () => {
				const { again } = await saveAsSavings();
				await sent[0].answer(refused(unsure), () =>
					again(next(), unsure, now({ kind: 'savings', startingCapital: 900 }))
				);
				await settled();
				await expect.element(invest()).not.toBeInTheDocument();
				await expect.element(here().getByRole('alert')).not.toBeInTheDocument();
				const says = 'This goal is savings now, with €900 saved at the start.';
				expect(focused()).toBe(says);
				await expect.element(inHere('Saved at the start')).toHaveValue(900);
				expect(seen()).toContain('Money you log from now on comes on top of this.');
				await press('Continue');
				expect(title()).toBe('New kitchen');
				expect(sent).toHaveLength(1);
			});

			test('and then another amount', async () => {
				const { again } = await saveAsSavings();
				await sent[0].answer(refused(unsure), () =>
					again(next(), unsure, now({ kind: 'savings', startingCapital: 900 }))
				);
				await settled();
				await inHere('Saved at the start').fill('950.5');
				// What was not known is known by now.
				await expect.element(here().getByRole('alert')).not.toBeInTheDocument();
				await press('Save');
				expect(sent[1].fields).toEqual({
					goalId: JAPAN.id,
					startedAs: 'savings',
					startedIn: 'EUR',
					startingCapital: '950.5'
				});
				// This one did not arrive.
				await sent[1].answer(refused(unsure), () =>
					again(next(), unsure, now({ kind: 'savings', startingCapital: 900 }))
				);
				await settled();
				await expect.element(here().getByRole('alert')).toHaveTextContent(unsure.problem);
				await expect.element(inHere('Saved at the start')).toHaveValue(950.5);
				await expect.element(button('Save')).toBeVisible();
			});

			test('of our own server stays until the goal has loaded again', async () => {
				const isSavings = () => now({ kind: 'savings', startingCapital: 900 });
				const { again } = await ask();
				await again(next(), null, isSavings());
				const alert = () => here().getByRole('alert');
				await inHere('Saved at the start').fill('950');
				await press('Save');
				await sent[0].answer({ type: 'error', error: new Error('offline') });
				await settled();
				await expect.element(alert()).toHaveTextContent(unsure.problem);
				// Not what is stored: 950 may be.
				await inHere('Saved at the start').fill('900');
				await expect.element(button('Continue')).toBeVisible();
				await expect.element(alert()).toHaveTextContent(unsure.problem);
				await again(null);
				await expect.element(alert()).toHaveTextContent(unsure.problem);
				await again(next(), null, isSavings());
				await expect.element(alert()).not.toBeInTheDocument();
			});

			test('that was not saved can be sent again', async () => {
				const { again } = await saveAsSavings();
				await sent[0].answer(refused(unsure), () => again(next(), unsure, now({})));
				await settled();
				await expect.element(here().getByRole('alert')).toHaveTextContent(unsure.problem);
				expect(page.getByText(unsure.problem).elements()).toHaveLength(1);
				await expect.element(button('Save')).toHaveFocus();
				await press('Save');
				expect(sent[1].fields).toMatchObject({ startedAs: 'invest', startingCapital: '900' });
			});

			test('without the goal after it: the warning stays with the other choice', async () => {
				const { again } = await saveAsSavings();
				await sent[0].answer(refused(unsure), () => again(null, unsure));
				await settled();
				await expect.element(button('Save')).toHaveFocus();
				await expect.element(inHere('How much is saved today?')).toHaveValue(900);
				await pick('Invested, as it is');
				await expect.element(here().getByRole('alert')).toHaveTextContent(unsure.problem);
				await again(next(), null, now({ kind: 'savings', startingCapital: 900 }));
				await expect.element(invest()).not.toBeInTheDocument();
				expect(seen()).toContain('This goal is savings now, with €900 saved at the start.');
				await expect.element(here().getByRole('alert')).not.toBeInTheDocument();
			});
		});

		describe('one that changed elsewhere', () => {
			test('is savings: what is stored, not what was typed for an invested goal', async () => {
				const { again } = await saveAsSavings();
				await sent[0].answer(refused(changed), () =>
					again(next(), changed, now({ kind: 'savings', startingCapital: 800 }))
				);
				await settled();
				await expect.element(invest()).not.toBeInTheDocument();
				await expect.element(here().getByRole('alert')).toHaveTextContent(changed.problem);
				expect(seen()).toContain('This goal is savings now, with €800 saved at the start.');
				await expect.element(inHere('Saved at the start')).toHaveValue(800);
				await expect.element(button('Continue')).toBeVisible();
			});

			test('and does not load: the sentence stays with the other choice', async () => {
				const { again } = await saveAsSavings();
				await sent[0].answer(refused(changed), () => again(null, changed));
				await settled();
				await pick('Invested, as it is');
				await expect
					.element(here().getByRole('alert'))
					.toHaveTextContent(/^This goal changed in the meantime\.$/);
			});

			const removed = { problem: 'This goal was removed.', reload: true };
			test.each([
				['with', true],
				['without', false]
			])('was removed, %s the goals after it: only Continue', async (_name, loads) => {
				const { again } = await saveAsSavings();
				const goals = stored(next(), 'invest').slice(1);
				await sent[0].answer(refused(removed), () =>
					loads ? again(next(), removed, { goals }) : again(null, removed)
				);
				await settled();
				expect(title()).toBe('Summer in Japan');
				expect(seen()).toBe('Where does this money live? This goal was removed. Continue');
				expect(focused()).toBe('This goal was removed.');
				await press('Continue');
				expect(title()).toBe('New kitchen');
				expect(sent).toHaveLength(1);
			});

			test('before its turn is not asked about', async () => {
				const { again } = await ask();
				const goals = stored(next(), 'invest');
				goals[1].kind = 'savings';
				await again(next(), null, { goals });
				expect(document.querySelector('header .count')).toBeNull();
				await expect.element(here().getByRole('button', { name: 'See my plan' })).toBeVisible();
			});
		});

		test('in another currency now: the amount is not in that one', async () => {
			const { again } = await saveAsSavings();
			await sent[0].answer(refused(changed), () =>
				again(next(), changed, now({ baseCurrency: 'USD' }))
			);
			await settled();
			await expect.element(here().getByRole('alert')).toHaveTextContent(changed.problem);
			await expect.element(inHere('How much is saved today?')).toHaveValue(null);
			await expect.element(inHere('How much is saved today?')).toHaveAccessibleDescription('USD');
		});

		test('in another currency before it was sent: asks first', async () => {
			const { again } = await ask();
			await pick('Savings');
			await inHere('How much is saved today?').fill('900');
			await again(next(), null, now({ baseCurrency: 'USD' }));
			expect(seen()).toContain('What you typed is not converted. Is it in USD?');
			await press('Yes, it is in USD');
			expect(sent).toEqual([]);
			expect(seen()).not.toContain('not converted');
			await press('Save');
			expect(sent[0].fields).toMatchObject({ startedIn: 'USD', startingCapital: '900' });
		});

		test('the focus is not lost with a refusal that is about no field', async () => {
			const { again } = await ask();
			await pick('Savings');
			await inHere('How much is saved today?').fill('900');
			(page.getByRole('radio', { name: 'Savings' }).element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await settled();
			// The choice is disabled while it is sent.
			(document.activeElement as HTMLElement).blur();
			await sent[0].answer(refused(unsure), () => again(next(), unsure, now({})));
			await settled();
			expect(focused()).toBe(unsure.problem);
		});

		test('the second click of a double click does not answer for the next goal', async () => {
			await ask();
			const click = (detail: number) =>
				here()
					.getByRole('button', { name: detail === 1 ? 'Continue' : 'See my plan' })
					.element()
					.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
			click(1);
			await settled();
			expect(title()).toBe('New kitchen');
			click(2);
			await settled();
			expect(title()).toBe('New kitchen');
			expect(navigation.goto).not.toHaveBeenCalledWith('/goals');
		});

		test('new names come first, and one of them is not asked again', async () => {
			const first = old();
			const goals = stored(first, 'invest');
			const screen = await show(first, '', { goals });
			await wish('Boat')();
			await press('Continue');
			await save(screen, next());
			await screen.again(next(), null, { goals });
			await press('Continue');
			expect(title()).toBe('Boat');
			await inHere('Price').fill('900');
			await press('Add this goal');
			const p = withGoals(next(), row('A', 'Boat', { kind: 'invest' }));
			await goalIsSaved(screen, 'A', p, { change: invested(p) });
			await press('Continue');
			expect(title()).toBe('Summer in Japan');
			await press('Continue');
			expect(title()).toBe('New kitchen');
			await expect.element(here().getByRole('button', { name: 'See my plan' })).toBeVisible();
		});

		test('parked ones too, never a debt, savings, or one that is over', async () => {
			const first = plan(short);
			first.isSetUp = false;
			const goals = stored(first, 'savings');
			goals[1].kind = 'debt';
			goals[2].kind = 'invest';
			goals[3].kind = 'invest';
			goals[3].status = 'completed';
			await ask(first, goals);
			expect(title()).toBe(goals[2].name);
			expect(document.querySelector('header .count')).toBeNull();
		});

		test('not asked when the plan was set up before', async () => {
			await show(plan(short), '?step=3', invested(plan(short)));
			await expect.element(link('See my plan')).toBeVisible();
		});

		test('opened by its address before the numbers, with the figures there are', async () => {
			const screen = await show(old(), '?step=4', invested(old()));
			await expect.element(heading(PLACE)).toBeVisible();
			await pick('Savings');
			await inHere('How much is saved today?').fill('0');
			await press('Save');
			await sent[0].answer({ ...savedGoal, data: { done: 'The goal is saved.' } }, () =>
				screen.again(old())
			);
			await settled();
			expect(seen()).toContain('This goal needs €417 a month for 12 months');
		});
	});

	test('in another currency than when the price was typed it asks first', async () => {
		const first = plan(notSetUp);
		const screen = await toLastStep(first, wish('Boat'), first);
		await inHere('Price').fill('5000');
		await back('?step=2');
		const p = { ...plan(short), currency: 'USD' };
		await save(screen, p);
		await press('Continue');
		expect(seen()).toContain('What you typed is not converted. Is it in USD?');
		await expect.element(inHere('Currency')).toHaveValue('USD');
		sent.length = 0;
		await press('Yes, it is in USD');
		expect(sent).toEqual([]);
		await press('Add this goal');
		expect(sent[0].fields).toMatchObject({ targetAmount: '5000', baseCurrency: 'USD' });
	});
});

const pages: [string, () => MoneyPlan, string][] = [
	['the wishes', () => plan(short), ''],
	['no goals', () => plan(empty), ''],
	['goals that are not counted', () => plan(leftOut), ''],
	['the numbers', () => plan(notSetUp, { guess: 700 }), '?step=2'],
	['4 months', () => plan(fourMonths), '?step=2'],
	['no numbers', () => plan(empty), '?step=2'],
	['below zero', () => plan(belowZero), '?step=2'],
	['an old goal', () => plan(notSetUp), '?step=4'],
	['the rest', () => plan(short), '?step=3'],
	['only costs', () => noMonth(plan(fourMonths)), '?step=3'],
	[
		'one entered month',
		() => plan(empty, { spendingSource: 'entered', monthlySpending: 2000 }),
		'?step=2'
	]
];
describe.each(pages)('%s', (_name, shown, address) => {
	const goals = () => stored(shown(), 'invest');
	test('fits on a phone, with room for a finger', async () => {
		await page.viewport(390, 844);
		const { container } = await show(shown(), address, { goals: goals() });
		await expect.element(link('Close')).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
		const small = [
			...container.querySelectorAll('a, button, input:not([type=hidden], .sr-only), select')
		]
			.map((one) => ({ name: words(one) || one.id, height: one.getBoundingClientRect().height }))
			.filter(({ height }) => height < 44);
		expect(small).toEqual([]);
	});

	test('leaves no English in Portuguese', async () => {
		const { yearlyCosts, leftOut: missing } = shown();
		const names = new Set([...yearlyCosts, ...missing, ...goals()].map(({ name }) => name));
		const texts = (container: Element) => {
			const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
			const found = new Set<string>();
			while (walker.nextNode()) {
				const text = words(walker.currentNode.parentElement);
				if (/\p{L}/u.test(text) && !/^(EUR|Euro|US Dollar)/.test(text) && !names.has(text))
					found.add(text);
			}
			return found;
		};
		const english = await show(shown(), address, { goals: goals() });
		const before = texts(english.container);
		await english.unmount();
		app.page.data.locale = 'pt-PT';
		const after = texts((await show(shown(), address, { goals: goals() })).container);
		expect([...after].filter((text) => before.has(text))).toEqual([]);
		expect(after.size).toBeGreaterThan(5);
	});
});

test('a long name leaves room for Close on a phone', async () => {
	await page.viewport(390, 844);
	await show(plan(notSetUp), '');
	await inHere('New goal').fill('Boat'.repeat(20));
	await press('Continue');
	await visit('/goals/setup?step=4');
	expect(title()).toBe('Boat'.repeat(20));
	const right = (one: Element) => one.getBoundingClientRect().right;
	expect(right(link('Close').element())).toBeLessThanOrEqual(390);
	expect(right(document.querySelector('h1')!)).toBeLessThan(330);
});

test('the last step on a phone and in Portuguese', async () => {
	await page.viewport(390, 844);
	app.page.data.locale = 'pt-PT';
	const english = new Set(Object.entries(portuguese).flatMap(([en, pt]) => (en === pt ? [] : en)));
	const fits = () => {
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
		const texts = [...document.querySelectorAll('.setup :not(style)')]
			.filter((one) => one.childElementCount === 0)
			.map(words);
		expect(texts.filter((text) => english.has(text))).toEqual([]);
	};
	const screen = await show(plan(empty), '');
	await press('Adicionar fundo de emergência');
	await press('Adicionar uma dívida');
	await press('Continuar');
	const p = { ...plan(short), goals: [], parked: [] };
	await save(screen, p);
	await press('Continuar');
	expect(title()).toBe('Fundo de emergência');
	fits();
	await press('Passar à frente');
	expect(title()).toBe('Uma dívida');
	fits();
	document.querySelector<HTMLElement>('.step:not([hidden]) [data-nq-btn=primary]')!.click();
	await tick();
	const done = { done: 'The goal is saved.', id: debts.goals[1].id };
	await sent
		.at(-1)!
		.answer({ type: 'success', status: 200, data: done }, () => screen.again(plan(debts)));
	await settled();
	expect(seen()).toMatch(/^O objetivo está guardado\. Pagar por mês .* durante 12 meses/);
	fits();
});
