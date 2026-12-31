import { tick } from 'svelte';
import { SvelteURL } from 'svelte/reactivity';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import belowZero from '#lib/features/dashboard/goals/__fixtures__/belowZero.json';
import fourMonths from '#lib/features/dashboard/goals/__fixtures__/four-months.json';
import empty from '#lib/features/dashboard/goals/__fixtures__/not-set-up-empty.json';
import notSetUp from '#lib/features/dashboard/goals/__fixtures__/not-set-up-with-goals.json';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';
import type { MoneyPlan, MoneyPlanRealNumber } from '#lib/features/dashboard/goals/plan-types.js';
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
async function show(shown: MoneyPlan | null, address = '') {
	app.page.url.search = address;
	const props = (p: MoneyPlan | null, form: unknown) =>
		({ data: { plan: p, currencies }, form }) as never;
	const screen = await render(Page, props(shown, null));
	return {
		container: screen.container,
		unmount: () => screen.unmount(),
		text: () => words(screen.container),
		/** The page with another plan. */
		again: (p: MoneyPlan | null, form: unknown = null) => screen.rerender(props(p, form))
	};
}

const field = (name: string) => page.getByLabelText(name, { exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });
const link = (name: string) => page.getByRole('link', { name, exact: true });
const heading = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
const HAVE = 'What do you really have?';
const REST = 'Where does the rest go?';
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
		await show(plan(notSetUp));
		await expect.element(heading(HAVE)).toBeVisible();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Set up goals');
		const bar = page.getByRole('progressbar');
		await expect.element(bar).toHaveAttribute('aria-valuetext', 'Step 1 of 2');
		await expect.element(link('Close')).toHaveAttribute('href', '/goals');
		await expect.element(button('Back')).not.toBeInTheDocument();
	});

	test.each([
		['?step=2', HAVE],
		['?step=3', REST],
		['?step=9', HAVE],
		['?step=', HAVE]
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
			.toHaveAttribute('aria-valuetext', 'Step 2 of 2');
		await visit('/goals/setup', {}, 'popstate');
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
		await visit('/goals/setup', {}, 'popstate');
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
		const extra = { ...plan(short, { yearlyCostsNotInSpending: 51.67 }), extraPerMonth: 100 };
		await show(extra);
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
		await visit('/goals/setup', {}, 'popstate');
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
			await visit('/goals/setup');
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

const pages: [string, () => MoneyPlan, string][] = [
	['the numbers', () => plan(notSetUp, { guess: 700 }), ''],
	['4 months', () => plan(fourMonths), ''],
	['no numbers', () => plan(empty), ''],
	['below zero', () => plan(belowZero), ''],
	['the rest', () => plan(short), '?step=3'],
	['only costs', () => noMonth(plan(fourMonths)), '?step=3'],
	['one entered month', () => plan(empty, { spendingSource: 'entered', monthlySpending: 2000 }), '']
];
describe.each(pages)('%s', (_name, shown, address) => {
	test('fits on a phone, with room for a finger', async () => {
		await page.viewport(390, 844);
		const { container } = await show(shown(), address);
		await expect.element(link('Close')).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
		const small = [...container.querySelectorAll('a, button, input, select')]
			.map((one) => ({ name: words(one) || one.id, height: one.getBoundingClientRect().height }))
			.filter(({ height }) => height < 44);
		expect(small).toEqual([]);
	});

	test('leaves no English in Portuguese', async () => {
		const names = new Set(shown().yearlyCosts.map((cost) => cost.name));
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
		const english = await show(shown(), address);
		const before = texts(english.container);
		await english.unmount();
		app.page.data.locale = 'pt-PT';
		const after = texts((await show(shown(), address)).container);
		expect([...after].filter((text) => before.has(text))).toEqual([]);
		expect(after.size).toBeGreaterThan(5);
	});
});
