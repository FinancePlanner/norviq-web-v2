import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { paletteActions, runPaletteItem } from './command-palette/palette.js';
import QuickExpenseHost, { quickExpenseChunk } from './QuickExpenseHost.svelte';

// The shell's one listener for `openQuickExpense`: it takes the event before the
// form's code is there, and falls back to the full page when that code fails.

const nav = vi.hoisted(() => ({
	goto: vi.fn<(href: string) => Promise<void>>(() => Promise.resolve()),
	refreshAll: vi.fn<() => Promise<void>>(() => Promise.resolve()),
	beforeNavigate: () => {}
}));
vi.mock('$app/navigation', () => nav);
vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/markets'), data: { locale: 'en' } }
}));

const load = quickExpenseChunk.load;
const record = paletteActions((s) => s).find((a) => a.label === 'Record spend')!;
const dialog = () => page.getByRole('dialog', { name: 'Add expense' });

function openEvent() {
	const e = new CustomEvent('openQuickExpense', { cancelable: true });
	window.dispatchEvent(e);
	return e;
}

beforeEach(() => {
	nav.goto.mockClear();
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ currency: 'EUR' })))
	);
});

afterEach(() => {
	quickExpenseChunk.load = load;
	vi.unstubAllGlobals();
});

describe('QuickExpenseHost', () => {
	it('takes the event before the form has loaded, so the palette does not navigate', async () => {
		let release = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		quickExpenseChunk.load = async () => {
			await gate;
			return load();
		};
		render(QuickExpenseHost);
		const go = vi.fn<(href: string) => void>();
		runPaletteItem(record, go);
		expect(go).not.toHaveBeenCalled();
		await expect.element(dialog()).not.toBeInTheDocument();

		release();
		await expect.element(dialog()).toBeVisible();
		expect(nav.goto).not.toHaveBeenCalled();
	});

	it('goes to the full page when the form fails to load, and tries again next time', async () => {
		const flaky = vi
			.fn<typeof load>()
			.mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
			.mockImplementation(load);
		quickExpenseChunk.load = flaky;
		render(QuickExpenseHost);

		expect(openEvent().defaultPrevented).toBe(true);
		await expect.poll(() => nav.goto.mock.calls).toEqual([['/expenses/record']]);

		openEvent();
		await expect.element(dialog()).toBeVisible();
		expect(flaky).toHaveBeenCalledTimes(2);
	});

	it('opens again after a close without a second import', async () => {
		const once = vi.fn<typeof load>(load);
		quickExpenseChunk.load = once;
		render(QuickExpenseHost);
		openEvent();
		openEvent();
		await expect.element(dialog()).toBeVisible();

		window.dispatchEvent(new CustomEvent('closeQuickExpense'));
		await expect.element(dialog()).not.toBeInTheDocument();

		openEvent();
		await expect.element(dialog()).toBeVisible();
		expect(once).toHaveBeenCalledOnce();
	});

	it('stays closed when it is closed while the form loads', async () => {
		let fail = () => {};
		quickExpenseChunk.load = () =>
			new Promise((_, reject) => {
				fail = () => reject(new TypeError('offline'));
			});
		render(QuickExpenseHost);
		openEvent();
		window.dispatchEvent(new CustomEvent('closeQuickExpense'));
		fail();
		await Promise.resolve();
		expect(nav.goto).not.toHaveBeenCalled();
	});
});
