import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../routes/layout.css';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

import RhythmShells from './__fixtures__/RhythmShells.svelte';

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	document.body.innerHTML = '';
	await page.viewport(innerWidth, innerHeight);
});

const mount = (html: string) => {
	document.body.innerHTML = html;
};
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => all(selector)[0];
const rect = (el: Element) => el.getBoundingClientRect();
/** The room between the bottom of each element and the top of the next one. */
const gaps = (selector: string) => {
	const boxes = all(selector).map(rect);
	return boxes.slice(1).map((box, i) => Math.round(box.top - boxes[i].bottom));
};
const topSpace = (selector: string, container: string) =>
	Math.round(rect(one(selector)).top - rect(one(container)).top);

const blocks = (pageClass = '') => `
	<div class="app-page-content ${pageClass}">
		<div data-block>One</div>
		<div data-block class="mt-4">Two</div>
		<div data-block class="mt-20 mb-8">Three</div>
		<div data-block class="command-status-bar">Four</div>
	</div>`;

describe('the blocks of a page', () => {
	it('are 24px apart, whatever margin each one asks for', async () => {
		await page.viewport(1200, 900);
		mount(blocks());
		expect(gaps('[data-block]')).toEqual([24, 24, 24]);
	});

	it('do not start below a gap when the first child is hidden', () => {
		// A flow root, so that a margin on the block cannot collapse out of the page.
		mount(`
			<div class="app-page-content flow-root">
				<div hidden>Error</div>
				<div style="display: none;">Modal</div>
				<div class="hidden">Gone</div>
				<input type="hidden" value="1" />
				<div id="feedback"></div>
				<div data-block class="mt-6">One</div>
			</div>`);
		expect(topSpace('[data-block]', '.app-page-content')).toBe(0);
	});

	it.each([
		['a page', false],
		['a settings page', true]
	])('%s: empty and closed shells take no room', async (_, settings) => {
		await page.viewport(1200, 900);
		render(RhythmShells, { document: settings });
		await expect.element(page.getByText('Three')).toBeVisible();
		expect(gaps('[data-block]')).toEqual([24, 24]);
		// The title to the first block, past the shells above it.
		const first = rect(one('[data-block]')).top - rect(one('.app-page-content header')).bottom;
		expect(Math.round(first)).toBe(24);
		// An overlay keeps covering the screen.
		expect(rect(one('[data-overlay]')).top).toBe(0);
	});

	it('keep a settings message one gap from the blocks around it', async () => {
		render(RhythmShells, { document: true, message: 'Saved' });
		await expect.element(page.getByText('Saved')).toBeVisible();
		const [before, after] = all('[data-block]').map(rect);
		const banner = rect(one('.success-banner'));
		expect(Math.round(banner.top - before.bottom)).toBe(24);
		expect(Math.round(after.top - banner.bottom)).toBe(24);
	});

	it('keep a back link attached to the title under it', () => {
		render(RhythmShells, { document: true });
		const link = rect(one('.vigil-settings-back'));
		expect(Math.round(rect(one('.app-page-content header')).top - link.bottom)).toBe(8);

		document.body.innerHTML = `
			<div class="app-page-content">
				<a href="/crypto" class="block">Crypto</a>
				<div data-block class="mt-3">Bitcoin</div>
			</div>`;
		expect(Math.round(rect(one('[data-block]')).top - rect(one('a')).bottom)).toBe(8);
	});

	it.each([
		[1200, 20],
		[390, 16]
	])('are a card gap apart on the stock page at %ipx', async (width, gap) => {
		await page.viewport(width, 900);
		mount(blocks('stock-modern-page'));
		expect(gaps('[data-block]')).toEqual([gap, gap, gap]);
	});

	it.each(['assistant-page', 'terminal-page', 'groups-page'])('leave %s alone', (name) => {
		mount(`
			<div class="app-page-content ${name}">
				<div data-block>One</div>
				<div data-block class="mt-1">Two</div>
			</div>`);
		expect(gaps('[data-block]')).toEqual([4]);
	});
});

describe('.card-row', () => {
	const row = `
		<div class="app-page-content vigil-canvas-page">
			<div class="card-row">
				<section class="glass-card mt-6">Short</section>
				<section class="glass-card">
					<div style="height: 200px">Tall</div>
					<div style="overflow-x: auto"><table style="width: 1600px"><tbody><tr><td>Wide</td></tr></tbody></table></div>
				</section>
			</div>
		</div>`;
	const cards = () => all('.card-row > section').map(rect);
	const widensPage = () => document.documentElement.scrollWidth > window.innerWidth;

	it('sets two cards side by side with equal tops and heights', async () => {
		await page.viewport(1200, 900);
		mount(row);
		const [short, tall] = cards();
		expect(short.top).toBe(tall.top);
		expect(short.height).toBe(tall.height);
		expect(Math.round(tall.left - short.right)).toBe(20);
		expect(widensPage()).toBe(false);
	});

	it('is one column below 1024px', async () => {
		await page.viewport(900, 900);
		mount(row);
		const [short, tall] = cards();
		expect(short.left).toBe(tall.left);
		expect(Math.round(tall.top - short.bottom)).toBe(20);
		expect(widensPage()).toBe(false);
	});
});

describe('a card title', () => {
	it('is 12px above the content, also when the content asks for more', () => {
		mount(`
			<div class="app-page-content">
				<section class="glass-card">
					<div class="nq-panel-header"><h2 class="nq-panel-title">Position</h2></div>
					<div data-content class="mt-4">Content</div>
				</section>
			</div>`);
		const title = rect(one('.nq-panel-title'));
		expect(Math.round(rect(one('[data-content]')).top - title.bottom)).toBe(12);
	});
});
