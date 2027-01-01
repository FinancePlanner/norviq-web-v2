import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';

const state = vi.hoisted(() => ({
	page: { url: new URL('https://norviq.test/expenses/salary'), data: { features: {} } }
}));
vi.mock('$app/state', () => state);

import '../../../../../routes/layout.css';
import QuickAssistant from './QuickAssistant.svelte';

/** The column of the shell with a long page that ends in a control, scrolled to its end. */
function scrolled() {
	document.body.insertAdjacentHTML(
		'beforeend',
		`<div id="shell" class="app-column" style="position: fixed; inset: 0">
			<main class="app-main"><div style="height: 2000px"></div><button id="last" style="display: block; width: 100%; height: 44px">Save</button></main>
			<nav class="app-bottom-tabs"></nav>
		</div>`
	);
	const main = document.querySelector('main')!;
	main.scrollTop = main.scrollHeight;
	return { main, last: document.querySelector('#last')!.getBoundingClientRect() };
}
const star = () => document.querySelector('.quick-q-button')?.getBoundingClientRect();

describe('the end of a page', () => {
	beforeEach(() => {
		document.querySelector('#shell')?.remove();
		state.page.url = new URL('https://norviq.test/expenses/salary');
	});

	it('clears the round button on a phone', async () => {
		await page.viewport(390, 844);
		render(QuickAssistant);
		const { main, last } = scrolled();
		expect(star()!.height).toBe(64);
		expect(last.bottom).toBeLessThanOrEqual(star()!.top);
		// A control reached with the keyboard is scrolled clear of it as well.
		const { scrollPaddingBottom, paddingBottom } = getComputedStyle(main);
		expect(scrollPaddingBottom).toBe(paddingBottom);
	});

	it('keeps no room for it where there is none', async () => {
		await page.viewport(390, 844);
		const bare = getComputedStyle(scrolled().main).paddingBottom;
		document.querySelector('#shell')!.remove();
		state.page.url = new URL('https://norviq.test/assistant');
		render(QuickAssistant);
		expect(star()).toBeUndefined();
		expect(getComputedStyle(scrolled().main).paddingBottom).toBe(bare);
	});

	it('keeps none on a desktop', async () => {
		await page.viewport(1280, 900);
		render(QuickAssistant);
		expect(getComputedStyle(scrolled().main).paddingBottom).toBe('24px');
	});
});
