import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import '../../routes/layout.css';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://localhost/expenses'), form: null }
}));
vi.mock('$app/state', () => app);

import ImportSummaryPanel from '#lib/features/money/import/ImportSummaryPanel.svelte';
import PlanItemPanel from '#lib/features/money/expenses/panels/PlanItemPanel.svelte';
import { LONG, MONEY_PAGES, PLAN_ITEM } from './__fixtures__/money';

// How the pages under /expenses stand: the room between their parts, and nothing
// outside its box, at each width and with long names, millions and Portuguese.

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	cleanup();
	app.page.data.locale = 'en';
	document.documentElement.classList.remove('dark');
	document.documentElement.removeAttribute('data-theme');
	document.body.removeAttribute('style');
	await page.viewport(innerWidth, innerHeight);
});

/** The app shell takes 16px at each side on a phone, and the sidebar on a desktop. */
async function show(width: number, name: string) {
	await page.viewport(width, 900);
	document.body.style.padding = width < 1024 ? '16px' : '20px 20px 20px 276px';
	render(...MONEY_PAGES[name]);
}
const all = (selector: string, within: Element | Document = document) => [
	...within.querySelectorAll<HTMLElement>(selector)
];
const one = (selector: string, within: Element | Document = document) => {
	const found = all(selector, within)[0];
	if (!found) throw new Error(`nothing matches ${selector}`);
	return found;
};
const rect = (el: Element) => el.getBoundingClientRect();
const textBox = (el: Node) => {
	const range = document.createRange();
	range.selectNodeContents(el);
	return range.getBoundingClientRect();
};
const sideways = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
const title = (text: string) => {
	const found = all('h1, h2, h3').find((el) => el.textContent?.trim() === text);
	if (!found) throw new Error(`no title ${text}`);
	return found;
};

/** What starts or ends outside the page's column, unless a box around it scrolls. */
function outside(): string[] {
	const column = rect(one('.app-page-content'));
	const walker = document.createTreeWalker(one('.app-page-content'), NodeFilter.SHOW_TEXT);
	const found: string[] = [];
	let measured = 0;
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const parent = node.parentElement!;
		if (!node.textContent?.trim() || parent.closest('.sr-only, option, script')) continue;
		let scrolls = false;
		for (let up: Element | null = parent; up; up = up.parentElement)
			if (/auto|scroll/.test(getComputedStyle(up).overflowX) && up !== document.documentElement)
				scrolls = true;
		if (scrolls) continue;
		measured++;
		const box = textBox(node);
		if (box.right > column.right + 1 || box.left < column.left - 1)
			found.push(node.textContent.trim().slice(0, 30));
	}
	expect(measured, 'texts measured').toBeGreaterThan(3);
	return found;
}
/** What a field shows of its own accord and has no room for: each choice, a number, a hint. */
function cutInFields(): string[] {
	const pen = document.createElement('canvas').getContext('2d')!;
	const found: string[] = [];
	for (const el of all('.app-page-content :is(select, input:not([type="hidden"]))')) {
		if (!(el instanceof HTMLSelectElement || el instanceof HTMLInputElement)) continue;
		const css = getComputedStyle(el as Element);
		pen.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
		pen.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
		const isNumber = el.type === 'number';
		// The browser keeps room for the two small arrows of a number.
		const room =
			el.clientWidth -
			parseFloat(css.paddingLeft) -
			parseFloat(css.paddingRight) -
			(isNumber ? 15 : 0);
		const texts =
			el instanceof HTMLSelectElement
				? [...el.options].map((option) => option.text)
				: [el.placeholder, isNumber ? el.value : ''];
		for (const text of texts)
			if (pen.measureText(text).width > room) found.push(`${el.name}: ${text}`);
	}
	return found;
}
/** Two texts that lie on each other. */
function onEachOther(): string[] {
	const boxes: [string, DOMRect][] = [];
	const walker = document.createTreeWalker(one('.app-page-content'), NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (!node.textContent?.trim() || node.parentElement!.closest('.sr-only, option, svg')) continue;
		const range = document.createRange();
		range.selectNodeContents(node);
		for (const box of range.getClientRects())
			if (box.width > 1 && box.height > 1) boxes.push([node.textContent.trim().slice(0, 24), box]);
	}
	const found: string[] = [];
	boxes.forEach(([a, x], i) =>
		boxes.slice(i + 1).forEach(([b, y]) => {
			const wide = Math.min(x.right, y.right) - Math.max(x.left, y.left);
			const high = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
			if (wide > 2 && high > 4) found.push(`${a} / ${b}`);
		})
	);
	return found;
}

describe('every page', () => {
	it.each(Object.keys(MONEY_PAGES))('%s keeps its texts in the column', async (name) => {
		app.page.data.locale = 'pt-PT';
		for (const width of [320, 390, 768, 1440]) {
			await show(width, name);
			expect(sideways(), `${width}`).toBeLessThanOrEqual(0);
			expect(outside(), `${width}`).toEqual([]);
			expect(onEachOther(), `${width}`).toEqual([]);
			cleanup();
		}
	});

	it.each(['pillar', 'year', 'bulk', 'financing', 'importReview'])(
		'%s has no card',
		async (name) => {
			await show(1440, name);
			expect(all('.app-page-content h1, .app-page-content h2').length).toBeGreaterThan(1);
			expect(all('.glass-card, .dash-panel').length).toBe(0);
		}
	);
});

describe('sections', () => {
	/** From the end of one part to the start of the next one, whichever way they stand. */
	const room = (a: Element, b: Element) => {
		const [x, y] = [rect(a), rect(b)];
		return Math.round(Math.max(y.top - x.bottom, y.left - x.right));
	};
	it.each(['pillar', 'importReview'])('%s: 24px apart', async (name) => {
		for (const width of [390, 1440]) {
			await show(width, name);
			const parts = all(
				name === 'importReview' ? '#review-form > section' : '.app-page-content > :not(a)'
			).filter((el) => rect(el).height > 0);
			expect(parts.length, `${width}`).toBeGreaterThan(2);
			for (let i = 1; i < parts.length; i++)
				expect(room(parts[i - 1], parts[i]), `${width}: part ${i}`).toBe(24);
			cleanup();
		}
	});

	it.each([
		['financing', 'form', '#financing-result'],
		['bulk', 'form', 'form + section']
	])('%s: the form and what is beside it do not touch', async (name, a, b) => {
		for (const [width, gap] of [
			[390, 24],
			[768, 24],
			[1440, 32]
		]) {
			await show(width, name);
			expect(room(one(a), one(b)), `${width}`).toBe(gap);
			cleanup();
		}
	});

	it('leave room between a title and the field or text under it', async () => {
		await show(390, 'importReview');
		const titles = all('#review-form .nq-panel-title');
		expect(titles.length).toBeGreaterThan(4);
		for (const el of titles)
			expect(
				rect(el.closest('.nq-panel-header')!.nextElementSibling!).top - rect(el).bottom,
				el.textContent ?? ''
			).toBeGreaterThanOrEqual(8);
	});
});

describe('the tables of an import', () => {
	it('can be scrolled with the keyboard, and have the name of their title', async () => {
		for (const width of [390, 1440]) {
			await show(width, 'importReview');
			const boxes = all('#review-form table').map((table) => table.parentElement!);
			const names = ['Where do these belong?', 'Columns', 'Rows'];
			expect(boxes.length).toBe(names.length);
			for (const [i, box] of boxes.entries()) {
				expect(getComputedStyle(box).overflowX).toBe('auto');
				await expect.element(page.getByRole('region', { name: names[i] })).toBe(box);
				expect(box.tabIndex).toBe(0);
				box.focus({ focusVisible: true });
				expect(document.activeElement).toBe(box);
				const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(box);
				expect(outlineStyle).not.toBe('none');
				const ring = parseFloat(outlineWidth) + parseFloat(outlineOffset);
				expect(rect(box).left).toBeGreaterThanOrEqual(ring);
				expect(document.documentElement.clientWidth - rect(box).right).toBeGreaterThanOrEqual(ring);
				for (let up = box.parentElement; up && up !== document.body; up = up.parentElement)
					expect(getComputedStyle(up).overflowX, up.className).toBe('visible');
			}
			cleanup();
		}
	});

	it('show the whole focus ring of what is in them', async () => {
		for (const width of [390, 1440]) {
			await show(width, 'importReview');
			const controls = all('#review-form table :is(select, input)');
			expect(controls.length).toBe(3);
			for (const el of controls) {
				let box = el.parentElement!;
				while (!/auto|scroll/.test(getComputedStyle(box).overflowX)) box = box.parentElement!;
				box.scrollLeft = el.matches('select') ? box.scrollWidth : 0;
				el.focus({ focusVisible: true });
				const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(el);
				expect(outlineStyle, el.getAttribute('name') ?? '').not.toBe('none');
				const ring = parseFloat(outlineWidth) + parseFloat(outlineOffset);
				expect(rect(el).left - rect(box).left, `${width} left`).toBeGreaterThanOrEqual(ring);
				expect(rect(box).right - rect(el).right, `${width} right`).toBeGreaterThanOrEqual(ring);
			}
			cleanup();
		}
	});
});

it('keeps the months of a finished import apart', async () => {
	await page.viewport(390, 900);
	const months = ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'];
	render(ImportSummaryPanel, {
		vm: { imported: 31, skipped: 0, failed: 0, createdCategories: [], months }
	});
	const links = all('a[href*="month="]').map(rect);
	expect(links.length).toBe(months.length);
	for (const [i, b] of links.slice(1).entries())
		expect(Math.max(b.left - links[i].right, b.top - links[i].bottom)).toBeGreaterThanOrEqual(8);
});

describe('the bulk editor', () => {
	it.each(['en', 'pt-PT'])('shows in full what is in its fields (%s)', async (locale) => {
		app.page.data.locale = locale;
		for (const width of [320, 360, 390, 640, 768, 1024, 1440]) {
			await show(width, 'bulk');
			expect(all('form :is(select, input[type="number"])').length).toBe(8);
			expect(cutInFields(), `${width}`).toEqual([]);
			cleanup();
		}
	});

	it('has the same field of every item at the same place', async () => {
		for (const width of [768, 1440]) {
			await show(width, 'bulk');
			for (const field of ['amount_', 'type_', 'percentage_', 'threshold_', 'eligible_']) {
				const left = all(`[name^="${field}"]`).map((el) => Math.round(rect(el).left));
				expect(left.length, field).toBe(2);
				expect(new Set(left).size, `${width} ${field}`).toBe(1);
			}
			cleanup();
		}
	});
});

describe('the spending log', () => {
	it('keeps the chart clear of the months under it', async () => {
		for (const width of [390, 1440]) {
			await show(width, 'year');
			const chart = rect(title('Monthly spending').closest('section')!);
			expect(chart.height).toBeGreaterThan(100);
			expect(rect(title('Month heatmap')).top - chart.bottom).toBeGreaterThanOrEqual(24);
			cleanup();
		}
	});

	it('keeps an amount of a month in one line', async () => {
		app.page.data.locale = 'pt-PT';
		await show(320, 'year');
		const amounts = all('.month-heatmap-spent');
		expect(amounts.length).toBe(12);
		for (const el of amounts) expect(rect(el).height, el.textContent ?? '').toBeLessThan(28);
	});

	it('shows the whole focus ring of a month', async () => {
		await show(390, 'year');
		const cells = all('.month-heatmap-cell');
		expect(cells.length).toBe(12);
		for (let up = cells[0].parentElement; up && up !== document.body; up = up.parentElement)
			expect(getComputedStyle(up).overflowX, up.className).toBe('visible');
	});

	it('can be read in dark, also a month without spending', async () => {
		document.documentElement.classList.add('dark');
		document.documentElement.dataset.theme = 'dark';
		await show(390, 'year');
		const texts = all('.month-heatmap-cell p');
		expect(texts.length).toBe(36);
		for (const el of texts) expect(contrast(el, 'color'), el.className).toBeGreaterThan(4.5);
		const tracks = all('.month-heatmap-cell > div');
		expect(tracks.length).toBe(12);
		for (const track of tracks) expect(contrast(track, 'backgroundColor')).toBeGreaterThan(1.5);
		const filled = tracks.map((el) => el.firstElementChild!).filter((el) => rect(el).width > 0);
		expect(filled.length).toBe(8);
		for (const el of filled) expect(contrast(el, 'backgroundColor')).toBeGreaterThan(3);
	});
});
/** The contrast of one colour of an element with the page behind it. */
function contrast(el: Element, of: 'color' | 'backgroundColor') {
	const canvas = document.createElement('canvas').getContext('2d')!;
	const [paper, ink] = [
		getComputedStyle(document.body).backgroundColor,
		getComputedStyle(el)[of]
	].map((css) => {
		canvas.fillStyle = css;
		canvas.fillRect(0, 0, 1, 1);
		const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => {
			const c = v / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
	});
	return Math.max(paper, ink) / Math.min(paper, ink);
}

describe('the bar of a pillar', () => {
	it('is full when more than the goal is spent, and says how much', async () => {
		await show(1440, 'pillar');
		const bar = one('.pillar-bar');
		expect(bar.getAttribute('aria-label')).toBe('97981% of goal spent');
		expect(rect(one('div', bar)).width).toBeCloseTo(rect(bar).width, 0);
	});
});

describe('an expense of a pillar', () => {
	it('can be edited and deleted with a thumb, and its name keeps its room', async () => {
		for (const width of [320, 390]) {
			await show(width, 'pillar');
			const row = one('li');
			expect(row.textContent).toContain(LONG);
			expect(textBox(one('p', row)).width, `${width}`).toBeGreaterThan(120);
			const actions = all('a, button', row);
			expect(actions.length).toBe(2);
			for (const el of actions) expect(rect(el).height).toBeGreaterThanOrEqual(44);
			const amount = textBox(one('.tabular-nums', row));
			expect(textBox(actions[1]).right, `${width}`).toBeCloseTo(amount.right, 0);
			cleanup();
		}
	});
});

describe('a form on a page of its own', () => {
	it.each([
		['planItem', 'Edit plan item'],
		['salary', 'Salary & pillar targets'],
		['editExpense', 'Edit expense'],
		['receipts', 'Scan receipts']
	])('%s has the title of a page and the width of its dialog', async (name, text) => {
		await show(1440, 'bulk');
		const like = getComputedStyle(one('h1'));
		const { fontSize, fontWeight, color } = like;
		cleanup();
		await show(1440, name);
		expect(getComputedStyle(title(text))).toMatchObject({ fontSize, fontWeight, color });
		expect(rect(title(text).closest('[id$="-panel"]')!).width).toBe(672);
	});

	it('leaves the title in the dialog as it was', () => {
		render(PlanItemPanel, { vm: PLAN_ITEM });
		expect(getComputedStyle(title('Edit plan item')).fontSize).toBe('20px');
	});

	it('has a line between the pillars of a salary, and no box', async () => {
		await show(390, 'salary');
		const pillars = all('.budget-pillar-field').map((el) => getComputedStyle(el));
		expect(pillars.length).toBe(2);
		for (const { borderTopWidth, borderLeftWidth } of pillars)
			expect([borderTopWidth, borderLeftWidth]).toEqual(['1px', '0px']);
	});

	it('gives the name of a scanned article its own line on a phone', async () => {
		for (const width of [320, 390]) {
			await show(width, 'receipts');
			const names = all('input[name$="_title"]');
			expect(names.length).toBe(2);
			for (const el of names) expect(rect(el).width, `${width}`).toBeGreaterThan(200);
			cleanup();
		}
	});
});
