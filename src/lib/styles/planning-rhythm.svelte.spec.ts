import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import '../../routes/layout.css';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://localhost/'), form: null, status: 200 }
}));
vi.mock('$app/state', () => app);
vi.mock('@tanstack/svelte-query', () => ({ createQuery: () => ({ data: undefined }) }));

import * as f from './__fixtures__/planning';
import Grow from '#lib/features/planning-tools/planning/GrowPage.svelte';
import Retire from '#lib/features/planning-tools/planning/RetirePage.svelte';
import Simulator from '#lib/features/planning-tools/simulator/SimulatorPage.svelte';
import Suggestion from '#lib/features/planning-tools/terminal/components/Suggestion.svelte';
import Scenarios from '../../routes/(app)/scenarios/+page.svelte';
import ChartBuilder from '../../routes/(app)/chart-builder/+page.svelte';
import Tax from '../../routes/(app)/tax/+page.svelte';
import Filing from '../../routes/(app)/tax/filing/+page.svelte';
import ScenarioPanel from '#lib/features/money/tax/components/ScenarioPanel.svelte';
import ActionPlan from '#lib/features/money/tax/components/ActionPlanPanel.svelte';
import Terminal from '../../routes/(app)/terminal/+page.svelte';
import More from '../../routes/(app)/more/+page.svelte';

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	cleanup();
	app.page.data.locale = 'en';
	document.body.removeAttribute('style');
	await page.viewport(innerWidth, innerHeight);
});

/** The app shell takes 16px at each side on a phone, and the sidebar on a desktop. */
async function show(width: number, component: unknown, props: Record<string, unknown>) {
	await page.viewport(width, 900);
	document.body.style.padding = width < 768 ? '16px' : '32px 32px 32px 288px';
	render(component as never, props as never);
}

const all = <T extends Element = HTMLElement>(
	selector: string,
	within: Element | Document = document
) => [...within.querySelectorAll<T & HTMLElement>(selector)];
const one = (selector: string) => all(selector)[0];
const rect = (el: Element) => el.getBoundingClientRect();
const byText = (selector: string, text: string) =>
	all(selector).find((el) => el.textContent?.trim() === text)!;
const heading = (text: string) => byText('h1, h2, h3', text);
const cardOf = (text: string) => heading(text).closest<HTMLElement>('.glass-card, .dash-panel')!;
/** Room between two boxes, whichever way they stand to each other. */
const between = (a: Element, b: Element) => {
	const x = rect(a),
		y = rect(b);
	return Math.round(
		Math.max(y.top - x.bottom, x.top - y.bottom, y.left - x.right, x.left - y.right)
	);
};
/** 16px on a phone, 20px from 768px: the padding inside a card, and the room between two. */
const cardGap = (width: number) => (width < 768 ? 16 : 20);
const sideways = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;

const columnRoom = (table: Element) =>
	Math.min(
		...all('tr', table).flatMap((row) => {
			const words = all('th, td', row).map((cell) => {
				const range = document.createRange();
				range.selectNodeContents(cell);
				return range.getBoundingClientRect();
			});
			return words.slice(1).map((box, i) => Math.round(box.left - words[i].right));
		})
	);
/** Elements that stick out of their card, outside a box that scrolls on its own. */
function stickingOut(): string[] {
	const found: string[] = [];
	for (const card of all('.glass-card, .dash-panel'))
		for (const el of all('*', card)) {
			if (!rect(el).width) continue;
			let up = el.parentElement;
			while (up && up !== card && !/auto|scroll|hidden/.test(getComputedStyle(up).overflowX))
				up = up.parentElement;
			if (up === card && rect(el).right > rect(card).right + 1)
				found.push(`${el.tagName} ${el.textContent?.trim().slice(0, 30)}`);
		}
	return found.concat(spilling());
}
/** Text that leaves the bordered box around it, such as a label's frame. */
function spilling(): string[] {
	const found: string[] = [];
	for (const card of all('.glass-card, .dash-panel')) {
		const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			let box = node.parentElement!;
			while (box !== card && parseFloat(getComputedStyle(box).borderRightWidth) === 0) {
				if (/auto|scroll|hidden/.test(getComputedStyle(box).overflowX)) break;
				box = box.parentElement!;
			}
			if (/auto|scroll|hidden/.test(getComputedStyle(box).overflowX)) continue;
			const range = document.createRange();
			range.selectNodeContents(node);
			if (
				node.textContent?.trim() &&
				rect(box).width > 1 &&
				range.getBoundingClientRect().right > rect(box).right + 1
			)
				found.push(`text ${node.textContent.trim().slice(0, 30)}`);
		}
	}
	return found;
}
/** Contrast of an element's text against everything painted behind it. */
const contrast = (el: Element) => {
	const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
	const paint = (colour: string) => {
		canvas.fillStyle = colour;
		canvas.fillRect(0, 0, 1, 1);
	};
	const luminance = () => {
		const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => {
			const c = v / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const chain: Element[] = [];
	for (let up: Element | null = el; up; up = up.parentElement) chain.unshift(up);
	paint(getComputedStyle(document.body).backgroundColor);
	for (const node of chain) paint(getComputedStyle(node).backgroundColor);
	const behind = luminance();
	paint(getComputedStyle(el).color);
	const ink = luminance();
	return (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05);
};

const titleSize = () => getComputedStyle(one('.nq-panel-title')).fontSize;
const sizesOf = (titles: string[]) =>
	Object.fromEntries(titles.map((t) => [t, getComputedStyle(heading(t)).fontSize]));
const same = (titles: string[], size: string) => Object.fromEntries(titles.map((t) => [t, size]));
const text = () => document.body.innerText;

const WIDTHS = [390, 1440];

describe('the planning pages', () => {
	const cases = [
		['Grow', Grow, { vm: f.growVM }, 'Your plan', 'What it becomes'],
		['Retirement', Retire, { vm: f.retireVM }, 'Your life, and your plan', 'You will need'],
		['Simulator', Simulator, { vm: f.simulatorVM }, 'Positions', 'What it would cost']
	] as const;

	it.each(cases)('%s keeps its two cards one card gap apart', async (_, page_, props, a, b) => {
		for (const width of WIDTHS) {
			await show(width, page_, props);
			expect(between(cardOf(a), cardOf(b)), `${width}`).toBe(cardGap(width));
			expect(sideways()).toBeLessThanOrEqual(0);
			cleanup();
		}
	});

	it('writes the simulator’s amounts in the money of the result', async () => {
		await show(390, Simulator, { vm: f.simulatorVM });
		expect(text()).toContain('$9,742.18');
		expect(text()).not.toMatch(/USD \d/);
	});
});

describe('scenario planning', () => {
	const props = { data: f.scenarioData };

	it('keeps run cards one card gap apart', async () => {
		for (const width of WIDTHS) {
			await show(width, Scenarios, props);
			const runs = all('article[id^="scenario-run-"]');
			expect(between(runs[0], runs[1]), `${width}`).toBe(cardGap(width));
			cleanup();
		}
	});

	it('keeps everything inside its card, in the narrow column too', async () => {
		for (const width of [390, 1280, 1440]) {
			await show(width, Scenarios, props);
			expect(stickingOut(), `${width}`).toEqual([]);
			const saved = [
				cardOf('Saved scenarios'),
				cardOf('Financial goals'),
				cardOf('Holding risk profiles')
			];
			for (const card of saved) expect(rect(card).width).toBeGreaterThanOrEqual(240);
			expect(between(saved[0], saved[1])).toBe(cardGap(width));
			expect(between(saved[1], saved[2])).toBe(cardGap(width));
			expect(sideways()).toBeLessThanOrEqual(0);
			cleanup();
		}
	});

	it('keeps the recent runs clear of the form above them', async () => {
		for (const width of [390, 800]) {
			await show(width, Scenarios, props);
			const form = cardOf('Build a stress test');
			const room = rect(heading('Recent runs')).top - rect(form).bottom;
			expect(Math.round(room), `${width}`).toBeGreaterThanOrEqual(16);
			cleanup();
		}
	});

	it('gives every card title one size', async () => {
		await show(1440, Scenarios, props);
		const titles = [
			'Build a stress test',
			'Saved scenarios',
			'Financial goals',
			'Holding risk profiles'
		];
		expect(sizesOf(titles)).toEqual(same(titles, titleSize()));
	});

	it('writes the dates of a historical event as dates', async () => {
		await show(390, Scenarios, props);
		expect(text()).not.toMatch(/\d{4}-\d{2}-\d{2}/);
		expect(all('option').map((o) => o.textContent)).toContain(
			'Global financial crisis (1 Sep 2008 – 9 Mar 2009)'
		);
	});
});

describe('the tax pages', () => {
	const tax = (jurisdiction: string, isPro = true) => ({
		data: { vm: f.taxVM(jurisdiction, isPro) },
		form: null
	});

	it('lines up the jurisdiction with the tax year', async () => {
		for (const width of WIDTHS) {
			await show(width, Tax, tax('US'));
			const year = one('input[name="taxYear"]');
			const jurisdiction = one('select[name="jurisdiction"]');
			expect(Math.round(rect(jurisdiction).top), `${width}`).toBe(Math.round(rect(year).top));
			cleanup();
		}
	});

	it('keeps cards one card gap apart', async () => {
		for (const width of WIDTHS) {
			await show(width, Tax, tax('US'));
			expect(between(cardOf('Tax profile'), cardOf('Opportunity alerts'))).toBe(cardGap(width));
			cleanup();
		}
	});

	it('gives card and section titles one size, and names the assumptions', async () => {
		await show(1440, Tax, tax('DE'));
		const titles = [
			'Assumptions',
			'Fund partial exemptions (Germany, InvStG §20)',
			'Annual fund values (Germany, InvStG §18)',
			'Tax profile',
			'Opportunity alerts',
			'Asset location',
			'Move the bond fund',
			'Opportunities',
			'Plan history',
			'Carried tax losses',
			'Workpapers'
		];
		expect(sizesOf(titles)).toEqual(same(titles, titleSize()));
		expect(document.getElementById('tax-assumptions-panel')).toBe(heading('Assumptions'));
		expect(document.getElementById('tax-drag-panel')).not.toBeNull();
		cleanup();
		await show(1440, Tax, tax('US', false));
		const free = 'Get the full tax workspace with Pro';
		expect(sizesOf([free])).toEqual(same([free], titleSize()));
	});

	/** The least room between the words of two columns, in any row. */
	it('keeps table columns apart, and the short tables whole on a phone', async () => {
		for (const width of WIDTHS) {
			await show(width, Tax, tax('ES'));
			const history = all('table').find((t) => t.textContent?.includes('Rebalancing drafts'))!;
			expect(columnRoom(history), `${width}`).toBeGreaterThanOrEqual(8);
			expect(stickingOut()).toEqual([]);
			expect(sideways()).toBeLessThanOrEqual(0);
			cleanup();
		}
		app.page.data.locale = 'pt-PT';
		for (const [width, panel, props] of [
			[360, ActionPlan, { plan: f.actionPlan }],
			[390, ActionPlan, { plan: f.actionPlan }],
			[1440, ActionPlan, { plan: f.actionPlan }],
			[390, ScenarioPanel, { s: f.taxScenario, submit: () => {} }]
		] as const) {
			await show(width, panel, props);
			const table = one('table');
			expect(columnRoom(table)).toBeGreaterThanOrEqual(8);
			const box = table.closest<HTMLElement>('.overflow-x-auto')!;
			expect(box.scrollWidth - box.clientWidth).toBe(0);
			cleanup();
		}
	});

	it('ends the projection card at its own padding', async () => {
		for (const width of WIDTHS) {
			await show(width, Tax, tax('US'));
			const card = document.getElementById('tax-drag-panel')!.closest('section')!;
			const deck = card.querySelector('.vigil-command-deck')!;
			expect(Math.round(rect(card).bottom - rect(deck).bottom), `${width}`).toBe(
				cardGap(width) + 1
			);
			cleanup();
		}
	});

	it('writes amounts in their own money and dates as dates', async () => {
		await show(390, Tax, { data: { vm: f.taxVM('DE') }, form: null });
		expect(text()).toContain('$12,345.60');
		expect(text()).toContain('$2,345.70 projected this year');
		expect(text()).toContain('30 Nov 2026');
		expect(text()).toContain('Opened 4 Mar 2026');
		expect(text()).not.toMatch(/USD \d|\d{4}-\d{2}-\d{2}/);
		cleanup();
		const vm = f.taxVM('US');
		vm.dashboard.summary.harvestableLosses = undefined as never;
		await show(390, Tax, { data: { vm }, form: null });
		const metric = byText('*', 'Harvestable losses').parentElement!;
		expect(metric.textContent).toContain('—');
	});

	it('writes the amounts of a scenario and of the filing pack', async () => {
		await show(390, ScenarioPanel, { s: f.taxScenario, submit: () => {} });
		expect(text()).toContain('$2,400.00');
		expect(text()).not.toMatch(/USD \d/);
		cleanup();
		await show(390, Filing, { data: { vm: f.filingVM } });
		expect(text()).toContain('€1,234.50');
		expect(text()).toContain('€200.00');
		// No figure for the tax withheld is not a zero.
		expect(text()).not.toContain('0.00 EUR');
		expect(byText('*', 'Tax withheld abroad').parentElement!.textContent).toContain('—');
		expect(all('td').map((td) => td.textContent?.trim())).toContain('4 Mar 2026');
	});
});

describe('the German fields of the tax profile', () => {
	it.each(['light', 'dark'])('can be read in %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await show(390, Tax, { data: { vm: f.taxVM('DE') }, form: null });
		const box = byText('p', 'German capital income').parentElement!;
		for (const el of all('p, label', box)) {
			expect(contrast(el), el.textContent?.trim()).toBeGreaterThanOrEqual(4.5);
		}
		document.documentElement.classList.remove('dark');
	});
});

describe('a phone, in Portuguese', () => {
	const pages: [string, unknown, Record<string, unknown>][] = [
		['grow', Grow, { vm: f.growVM }],
		['retire', Retire, { vm: f.retireVM }],
		['simulator', Simulator, { vm: f.simulatorVM }],
		['scenarios', Scenarios, { data: f.scenarioData }],
		['chart builder', ChartBuilder, { data: f.chartSearch }],
		['tax', Tax, { data: { vm: f.taxVM('ES') }, form: null }],
		['tax, Germany', Tax, { data: { vm: f.taxVM('DE') }, form: null }],
		['filing', Filing, { data: { vm: f.filingVM } }],
		['terminal', Terminal, { data: { vm: f.terminalVM } }]
	];

	it.each(pages)('%s keeps every card on the screen', async (_, component, props) => {
		app.page.data.locale = 'pt-PT';
		for (const width of [360, 390]) {
			await show(width, component, props);
			const wide = all('.glass-card, .dash-panel').map((card) => Math.round(rect(card).right));
			expect(Math.max(0, ...wide), `${width}`).toBeLessThanOrEqual(width - 16);
			expect(sideways()).toBeLessThanOrEqual(0);
			cleanup();
		}
	});

	it('keeps the report kind and its button one height', async () => {
		app.page.data.locale = 'pt-PT';
		await show(390, Tax, { data: { vm: f.taxVM('US') }, form: null });
		const height = (el: Element) => Math.round(rect(el).height);
		const pdf = byText('button', 'Gerar PDF');
		expect(height(pdf)).toBe(height(byText('button', 'Gerar CSV')));
		expect(height(one('select[name="kind"]'))).toBeLessThan(height(pdf) + 8);
		expect(stickingOut()).toEqual([]);
	});
});

describe('buttons side by side', () => {
	const heights = (labels: string[]) =>
		labels.map((l) =>
			Math.round(rect(byText('button, a.btn-secondary, select', l) as Element).height)
		);

	it('are one height', async () => {
		for (const width of WIDTHS) {
			await show(width, Filing, { data: { vm: f.filingVM } });
			const [pdf, csv] = heights(['Generate PDF', 'Generate CSV']);
			expect(csv, `filing ${width}`).toBe(pdf);
			cleanup();
			await show(width, Tax, { data: { vm: f.taxVM('US') }, form: null });
			const [a, b] = heights(['Generate PDF', 'Generate CSV']);
			expect(b, `workpapers ${width}`).toBe(a);
			cleanup();
			await show(width, Simulator, { vm: f.simulatorVM });
			const [run, save] = heights(['Simulate', 'Save']);
			expect(save, `simulator ${width}`).toBe(run);
			cleanup();
		}
	});
});

describe('the chart builder', () => {
	it('keeps the search and what it found a card gap apart', async () => {
		for (const width of WIDTHS) {
			await show(width, ChartBuilder, { data: f.chartSearch });
			const [search, results] = all('.glass-card');
			expect(between(search, results), `${width}`).toBe(cardGap(width));
			expect(getComputedStyle(heading('Search results')).fontSize).toBe(titleSize());
			expect(stickingOut()).toEqual([]);
			cleanup();
		}
	});
});

describe('terminal sizing', () => {
	it('shows one figure in a short-form cell until it is being edited', async () => {
		await show(390, Terminal, { data: { vm: f.terminalVM } });
		const input = one('input.tabular-nums[aria-label="Terminal market cap"]') as HTMLInputElement;
		const ink = () => getComputedStyle(input).color;
		expect(ink()).toBe('rgba(0, 0, 0, 0)');
		input.focus();
		await expect.poll(ink).not.toBe('rgba(0, 0, 0, 0)');
	});

	it('scrolls its table in its own box, not the whole page', async () => {
		for (const width of WIDTHS) {
			await show(width, Terminal, { data: { vm: f.terminalVM } });
			expect(sideways(), `${width}`).toBeLessThanOrEqual(0);
			expect(stickingOut()).toEqual([]);
			const note = byText('p', 'Not advice.');
			expect(between(one('.terminal-layout'), note)).toBe(24);
			cleanup();
		}
	});

	it('writes the day of a suggestion as a date', async () => {
		await show(390, Suggestion, {
			vm: {
				rowID: 'a',
				kind: 'facts',
				ticker: 'AMZN',
				state: 'ready',
				heading: 'Share facts',
				lines: [],
				rationale: '',
				asOf: '2026-09-30',
				sources: [],
				acceptVals: null,
				notes: [],
				message: ''
			},
			onaccept: () => {},
			ondismiss: () => {}
		});
		expect(text()).toContain('As of 30 Sep 2026');
	});
});

describe('the index pages', () => {
	it('keeps sections 24px apart', async () => {
		const items = [{ path: '/markets', label: 'Markets' }];
		await show(390, More, {
			data: {
				sections: [
					{ title: 'Intelligence', items },
					{ title: 'Community', items }
				]
			}
		});
		const [a, b] = all('.vigil-section');
		expect(between(a, b)).toBe(24);
	});
});

describe('no small label above a title', () => {
	it('leaves the saved-input cards to their titles', async () => {
		await show(390, Scenarios, { data: f.scenarioData });
		for (const title of ['Saved scenarios', 'Financial goals', 'Holding risk profiles']) {
			const card = cardOf(title);
			expect(Math.round(rect(heading(title)).top - rect(card).top), title).toBe(17);
		}
		expect(text()).not.toContain('Reusable inputs');
		const line = byText('p', 'Snapshot classification');
		expect(rect(line).top).toBeGreaterThanOrEqual(rect(heading('Holding risk profiles')).bottom);
	});

	it('names the projection card by its title, with the amount under it', async () => {
		await show(390, Tax, { data: { vm: f.taxVM('US') }, form: null });
		const title = heading('Tax drag projection');
		const card = title.closest('section')!;
		expect(title.className).toContain('nq-panel-title');
		expect(document.getElementById(card.getAttribute('aria-labelledby')!)).toBe(title);
		const figure = all('p', card).find((p) => p.textContent?.includes('projected this year'))!;
		expect(rect(figure).top).toBeGreaterThanOrEqual(rect(title).bottom);
	});

	it('gives the titles inside cards the shared style', async () => {
		await show(390, Tax, { data: { vm: f.taxVM('US') }, form: null });
		const size = titleSize();
		expect(getComputedStyle(heading('Account classification')).fontSize).toBe(size);
		const above = heading('Account classification').previousElementSibling!;
		expect(Math.round(rect(heading('Account classification')).top - rect(above).bottom)).toBe(24);
		cleanup();
		await show(390, ScenarioPanel, { s: f.taxScenario, submit: () => {} });
		expect(getComputedStyle(byText('h4', 'Allocation before and after')).fontSize).toBe(size);
	});
});

describe('a narrow phone, in Portuguese', () => {
	const lines = (el: Element) => {
		const range = document.createRange();
		range.selectNodeContents(el);
		return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
	};

	it('keeps each scenario type inside its box', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [360, 390]) {
			await show(width, Scenarios, { data: f.scenarioData });
			expect(spilling(), `${width}`).toEqual([]);
			cleanup();
		}
	});

	it('keeps a date in the plan history on one line', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [360, 390]) {
			await show(width, Tax, { data: { vm: f.taxVM('US') }, form: null });
			const table = all('table').find((t) => t.textContent?.includes('harvest'))!;
			expect(lines(table.querySelector('tbody td')!), `${width}`).toBe(1);
			cleanup();
		}
	});

	/** The words of the table that a line break falls inside. */
	const brokenWords = () =>
		all('th, td', one('table')).flatMap((cell) => {
			const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
			const found: string[] = [];
			for (let node = walker.nextNode() as Text; node; node = walker.nextNode() as Text)
				for (const word of node.data.matchAll(/[^ \t\n]+/g)) {
					const range = document.createRange();
					range.setStart(node, word.index);
					range.setEnd(node, word.index + word[0].length);
					if (range.getClientRects().length > 1) found.push(word[0]);
				}
			return found;
		});

	const reachable = (box: HTMLElement) => {
		expect(box.getAttribute('tabindex')).toBe('0');
		expect(box.getAttribute('role')).toBe('region');
		expect(box.getAttribute('aria-label')).toBeTruthy();
		box.focus();
		expect(document.activeElement).toBe(box);
	};

	it('never breaks a number of an action plan', async () => {
		app.page.data.locale = 'pt-PT';
		const legs = [
			[1234.5, 'planned'],
			[12345.6, 'completed'],
			[123456.78, 'cancelled']
		].map(([amount, status]) => ({
			...f.actionPlan.legs[0],
			id: String(status),
			status: String(status),
			notional: { amount: Number(amount), currency: 'USD' }
		}));
		for (const width of [360, 390]) {
			await show(width, ActionPlan, { plan: { ...f.actionPlan, legs } });
			expect(brokenWords(), `${width}`).toEqual([]);
			expect(columnRoom(one('table'))).toBeGreaterThanOrEqual(8);
			expect(sideways()).toBeLessThanOrEqual(0);
			reachable(one('table').parentElement!);
			cleanup();
		}
	});

	it('keeps the dates of the filing pack on one line', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [360, 390]) {
			await show(width, Filing, { data: { vm: f.filingVM } });
			const dates = all('td').filter((cell) => /\d{4}\s*$/.test(cell.textContent ?? ''));
			expect(dates.length).toBeGreaterThan(0);
			expect(dates.map(lines), `${width}`).toEqual(dates.map(() => 1));
			expect(sideways()).toBeLessThanOrEqual(0);
			reachable(one('table').parentElement!);
			cleanup();
		}
	});
});

describe('the report kind', () => {
	it('is wide enough to read on a narrow phone', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [360, 390]) {
			await show(width, Tax, { data: { vm: f.taxVM('US') }, form: null });
			const select = one('select[name="kind"]');
			expect(rect(select).width, `${width}`).toBeGreaterThanOrEqual(240);
			expect(stickingOut()).toEqual([]);
			cleanup();
		}
	});
});

describe('the tax filters', () => {
	const props = { data: { vm: f.taxVM('US') }, form: null };

	it('finds the fields by their labels', async () => {
		await show(390, Tax, props);
		await expect.element(page.getByLabelText('Tax year')).toHaveValue(2027);
		await expect.element(page.getByLabelText('Jurisdiction')).toHaveValue('US');
	});

	it('gives the button the height of the fields beside it', async () => {
		await show(1440, Tax, props);
		const year = one('input[name="taxYear"]');
		const button = byText('button', 'Update rules');
		expect(Math.round(rect(button).height)).toBe(Math.round(rect(year).height));
		expect(Math.round(rect(button).top)).toBe(Math.round(rect(year).top));
	});
});

describe('the Spanish review badge', () => {
	it.each(['light', 'dark'])('can be read in %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await show(390, Tax, { data: { vm: f.taxVM('ES') }, form: null });
		expect(contrast(byText('span', 'Review'))).toBeGreaterThanOrEqual(4.5);
		document.documentElement.classList.remove('dark');
	});
});

describe('the time of a suggestion', () => {
	it.each([
		['2026-09-30', 'As of 30 Sep 2026'],
		['2026-09-30T14:05:00Z', 'As of 30 Sep 2026, 14:05:00 UTC'],
		['2026-09-30 14:05', 'As of 30 Sep 2026 14:05'],
		['2026-09-30T14:05:09+01:00', 'As of 30 Sep 2026, 14:05:09+01:00'],
		['2026-09-30T23:30:00Z', 'As of 30 Sep 2026, 23:30:00 UTC'],
		['2026-09-30T00:30:00+02:00', 'As of 30 Sep 2026, 00:30:00+02:00'],
		['last week', 'As of last week']
	])('reads %s', async (asOf, shown) => {
		await show(390, Suggestion, {
			vm: {
				rowID: 'a',
				kind: 'facts',
				ticker: 'AMZN',
				state: 'ready',
				heading: 'Share facts',
				lines: [],
				rationale: '',
				asOf,
				sources: [],
				acceptVals: null,
				notes: [],
				message: ''
			},
			onaccept: () => {},
			ondismiss: () => {}
		});
		expect(text()).toContain(shown);
	});
});
