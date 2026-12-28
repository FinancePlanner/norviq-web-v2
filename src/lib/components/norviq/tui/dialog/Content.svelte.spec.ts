import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../../../routes/layout.css';
import DialogHarness from './__fixtures__/DialogHarness.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

// Budget, portfolio and watchlist panels bring this × in their header.
const panel = createRawSnippet(() => ({
	render: () =>
		'<div><h2>Edit expense</h2><button class="portfolio-form-close" aria-label="Close">×</button></div>'
}));
const closeButtons = () =>
	[...document.querySelectorAll<HTMLElement>('dialog [aria-label="Close"]')].filter((b) =>
		b.checkVisibility()
	);

describe('dialog.Content', () => {
	it("shows one close button when the panel has its own, and it's the one that works", async () => {
		await render(DialogHarness, { children: panel });
		await expect.element(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible();
		expect(closeButtons()).toHaveLength(1);
		await userEvent.click(page.getByRole('button', { name: 'Close' }));
		await expect.poll(() => document.querySelector('dialog')?.open).toBe(false);
	});

	it("keeps the panel's button in a dialog without one", async () => {
		await render(DialogHarness, { children: panel, hideCloseButton: true });
		await expect.element(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible();
		expect(closeButtons().map((b) => b.className)).toEqual(['portfolio-form-close']);
	});
});
