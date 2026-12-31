import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import '../../../../routes/layout.css';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => void>() }));

import * as vigil from './index.js';
import ModuleGridHarness from './__fixtures__/ModuleGridHarness.svelte';

const snippet = (html: string) => createRawSnippet(() => ({ render: () => html }));
const metric = (label: string) => ({
	label,
	value: '1 234 567',
	delta: 0.02,
	basis: 'no trimestre'
});
const figures = (count: number) =>
	['Detentores', 'Ações detidas', 'Dez maiores', 'Novas posições', 'Saídas']
		.slice(0, count)
		.map(metric);

const modules = () => [...document.querySelectorAll<HTMLElement>('.nq-module')];
const module = () => modules()[0];
const metrics = () => [...document.querySelectorAll<HTMLElement>('.command-metric')];
const strip = () => document.querySelector('.vigil-metric-strip')!.getBoundingClientRect();
const width = (el: Element) => el.getBoundingClientRect().width;
const height = (el: Element) => el.getBoundingClientRect().height;

const { innerWidth, innerHeight } = window;
beforeEach(() => page.viewport(1280, 900));
afterEach(async () => {
	document.documentElement.style.fontSize = '';
	await page.viewport(innerWidth, innerHeight);
});

describe('Module on a phone', () => {
	beforeEach(() => page.viewport(390, 844));

	it('fits a long title, tabs, actions and four figures', async () => {
		await render(vigil.Module, {
			title: 'Quem detém a Berkshire Hathaway, classe A',
			code: 'SECT',
			metrics: figures(4),
			expandHref: '/markets/x',
			actions: snippet('<button>Partilhar</button>'),
			tabs: snippet(
				'<nav class="segmented-control"><a class="segmented-link" href="/x">Aumentaram</a><a class="segmented-link" href="/y">Reduziram</a></nav>'
			)
		});
		expect(width(module())).toBeLessThanOrEqual(390);
		expect(module().scrollWidth).toBeLessThanOrEqual(module().clientWidth);
		expect(getComputedStyle(module()).padding).toBe('12px');
		const actions = [...module().querySelectorAll('a, button')];
		expect(actions).toHaveLength(4);
		for (const action of actions) expect(height(action)).toBeGreaterThanOrEqual(44);
	});

	it('cuts nothing when the text is twice as large', async () => {
		document.documentElement.style.fontSize = '200%';
		await render(vigil.Module, {
			title: 'Quem detém a Berkshire Hathaway, classe A',
			code: 'SECT',
			metrics: figures(4),
			expandHref: '/markets/x',
			actions: snippet('<button>Partilhar</button>'),
			tabs: snippet(
				`<nav class="segmented-control">${['Aumentaram', 'Reduziram', 'Novas', 'Fechadas']
					.map((tab) => `<a class="segmented-link" href="/x">${tab}</a>`)
					.join('')}</nav>`
			)
		});
		expect(module().scrollWidth).toBeLessThanOrEqual(module().clientWidth);
		// The title gets a line of its own before its words are broken.
		expect(width(module().querySelector('h2')!)).toBeGreaterThan(300);
	});

	it.each<[string, vigil.ModuleState]>([
		['empty', { kind: 'empty', message: 'None.', actionLabel: 'Find', actionHref: '/stocks' }],
		['filtered', { kind: 'filtered', onClear: () => {} }],
		['error', { kind: 'error', message: 'Could not load.' }],
		['pro', { kind: 'pro', benefit: 'See every fund.' }]
	])('%s: its action is easy to touch', async (_, state) => {
		await render(vigil.Module, { title: 'Owners', state });
		const actions = [...module().querySelectorAll('a, button')];
		expect(actions).toHaveLength(1);
		expect(height(actions[0])).toBeGreaterThanOrEqual(44);
	});
});

describe('Module', () => {
	it('clears the filters and tries again', async () => {
		const onClear = vi.fn<() => void>();
		const onRetry = vi.fn<() => void>();
		await render(vigil.Module, { title: 'A', state: { kind: 'filtered', onClear } });
		await userEvent.click(page.getByRole('button', { name: 'Clear filters' }));
		expect(onClear).toHaveBeenCalledOnce();
		await render(vigil.Module, { title: 'B', state: { kind: 'error', message: 'No.', onRetry } });
		await userEvent.click(page.getByRole('button', { name: 'Try again' }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	it.each(['stock-detail-page', 'overview-modern-page'])(
		'keeps its own look inside .%s',
		async (name) => {
			const target = document.createElement('div');
			target.className = name;
			document.body.appendChild(target);
			try {
				await render(vigil.Module, { target, props: { title: 'Owners' } });
				const style = getComputedStyle(module());
				expect(style.boxShadow).toBe('none');
				expect(style.borderRadius).toBe('16px');
				expect(style.borderWidth).toBe('1px');
				expect(style.padding).toBe('16px');
			} finally {
				target.remove();
			}
		}
	);

	it('fades in once, and not again when its state changes', async () => {
		const { rerender } = await render(vigil.Module, {
			title: 'Owners',
			state: { kind: 'loading' }
		});
		const fade = () => module().getAnimations();
		expect(fade()).toHaveLength(1);
		const [first] = fade();
		await first.finished;
		await rerender({ title: 'Owners', state: { kind: 'ready' } });
		expect(fade()).toHaveLength(0);
		expect(getComputedStyle(module()).opacity).toBe('1');
	});

	it('does not fade for a reader who asked for less motion', async () => {
		const reduce = (value: string) =>
			cdp().send('Emulation.setEmulatedMedia', {
				features: [{ name: 'prefers-reduced-motion', value }]
			});
		await reduce('reduce');
		try {
			await render(vigil.Module, { title: 'Owners' });
			expect(getComputedStyle(module()).animationName).toBe('none');
		} finally {
			await reduce('');
		}
	});
});

describe('ModuleGrid', () => {
	const spans: vigil.ModuleProps[] = [
		{ title: 'Small', span: 'small' },
		{ title: 'Medium', span: 'medium', metrics: figures(4) },
		{ title: 'Large', span: 'large' }
	];
	const box = (el: Element) => {
		const { y, width: w, height: h } = el.getBoundingClientRect();
		return { y: Math.round(y), width: Math.round(w), height: Math.round(h) };
	};
	const show = async (parent: number) => {
		await render(ModuleGridHarness, { width: parent, modules: spans });
		return modules().map(box);
	};

	it.each([600, 639])('%i px: one column', async (parent) => {
		const [small, medium, large] = await show(parent);
		expect([small.width, medium.width, large.width]).toEqual([parent, parent, parent]);
		expect(medium.y).toBe(small.y + small.height + 16);
		expect(large.y).toBe(medium.y + medium.height + 16);
	});

	it.each([640, 900, 1099])('%i px: two columns, large across both', async (parent) => {
		const [small, medium, large] = await show(parent);
		const column = (parent - 16) / 2;
		expect(Math.abs(small.width - column)).toBeLessThanOrEqual(1);
		expect(Math.abs(medium.width - column)).toBeLessThanOrEqual(1);
		expect(medium.y).toBe(small.y);
		expect(large.width).toBe(parent);
		expect(large.y).toBeGreaterThan(small.y);
	});

	it.each([1100, 1200])('%i px: twelve tracks, spans of 4, 6 and 12', async (parent) => {
		const [small, medium, large] = await show(parent);
		const track = (parent - 11 * 16) / 12;
		const span = (count: number) => count * track + (count - 1) * 16;
		expect(Math.abs(small.width - span(4))).toBeLessThanOrEqual(1);
		expect(Math.abs(medium.width - span(6))).toBeLessThanOrEqual(1);
		expect(medium.y).toBe(small.y);
		expect(large.width).toBe(parent);
	});

	it('has fewer columns for a reader with larger text', async () => {
		document.documentElement.style.fontSize = '200%';
		const [small, medium] = await show(1200);
		expect([small.width, medium.width]).toEqual([1200, 1200]);
	});

	it('gives the modules of one row the same height', async () => {
		const [small, medium] = await show(900);
		expect(small.height).toBe(medium.height);
		expect(small.height).toBeGreaterThan(100);
	});

	it('is closer together on a phone', async () => {
		await page.viewport(390, 844);
		const [small, medium] = await show(390);
		expect(medium.y).toBe(small.y + small.height + 12);
	});
});

describe('the figures of a module', () => {
	// The card is 34px wider than the strip: 16px of padding and a 1px border on each side.
	const show = async (stripWidth: number, count: number) => {
		await render(ModuleGridHarness, {
			width: stripWidth + 34,
			modules: [{ title: 'Owners', metrics: figures(count), span: 'large' }]
		});
		expect(strip().width).toBe(stripWidth);
		return metrics().map((el) => ({
			box: el.getBoundingClientRect(),
			style: getComputedStyle(el)
		}));
	};

	it.each([240, 400, 559])('%i px: hairlines meet between the rows', async (stripWidth) => {
		const [first, second, third, fourth] = await show(stripWidth, 4);
		expect(second.box.top).toBe(first.box.top);
		expect(second.style.borderLeftWidth).toBe('1px');
		expect(second.box.left).toBe(first.box.right);
		// The vertical line of a row ends where the row line starts.
		expect(second.box.bottom).toBeCloseTo(fourth.box.top, 1);
		expect(first.box.bottom).toBeCloseTo(third.box.top, 1);
		expect(third.style.borderTopWidth).toBe('1px');
		expect(fourth.style.borderTopWidth).toBe('1px');
		expect(fourth.box.right - third.box.left).toBeCloseTo(strip().width, 1);
		// 12px on both sides of the row line, and nothing under the last row.
		expect(first.style.paddingBottom).toBe('12px');
		expect(second.style.paddingBottom).toBe('12px');
		expect(third.style.paddingTop).toBe('12px');
		expect(fourth.box.bottom).toBeCloseTo(strip().bottom, 1);
		expect(fourth.style.paddingBottom).toBe('0px');
	});

	it.each([3, 5])('draws the last row line across the strip for %i figures', async (count) => {
		const all = await show(400, count);
		const last = all.at(-1)!;
		expect(last.box.width).toBeCloseTo(strip().width, 1);
		expect(last.style.borderTopWidth).toBe('1px');
		expect(all.at(-2)!.box.bottom).toBeCloseTo(last.box.top, 1);
		expect(all.at(-2)!.style.paddingBottom).toBe('12px');
	});

	it('uses the full width in four columns', async () => {
		const all = await show(560, 4);
		expect(new Set(all.map(({ box }) => box.top)).size).toBe(1);
		expect(all[0].style.paddingLeft).toBe('0px');
		expect(all[3].style.paddingRight).toBe('0px');
		expect(all[2].style.paddingRight).toBe('12px');
		expect(all.map(({ style }) => style.paddingBottom)).toEqual(['0px', '0px', '0px', '0px']);
	});

	it('stacks them in one column under 240px', async () => {
		const all = await show(239, 3);
		expect(new Set(all.map(({ box }) => box.left)).size).toBe(1);
		expect(all[1].style.borderTopWidth).toBe('1px');
		expect(all[1].box.top - all[0].box.bottom).toBeCloseTo(12, 1);
	});

	it('leaves the strip of a page as it was', async () => {
		await render(vigil.MetricStrip, {
			children: snippet('<div class="command-metric"><span>1</span></div>')
		});
		const style = getComputedStyle(document.querySelector('.vigil-metric-strip')!);
		expect(style.gap).toBe('16px');
		expect(style.marginBottom).not.toBe('0px');
		expect(getComputedStyle(metrics()[0]).padding).toBe('0px');
	});
});
