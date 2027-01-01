import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import { socialOff } from '#lib/nav.js';
import { sidebarDomains } from '#lib/nav/visible.js';
// With the styles, which AppShell.svelte.spec.ts leaves out: the rail folds by CSS.
import '../../../routes/layout.css';
import AppShellTestHost from './AppShellTestHost.svelte';
import { shell } from './shell-state.svelte.js';

vi.mock('$app/navigation', () => ({
	goto: () => Promise.resolve(),
	afterNavigate: () => {},
	beforeNavigate: () => {},
	refreshAll: () => Promise.resolve()
}));
vi.mock('$app/state', () => ({
	page: {
		url: new URL('http://localhost/dashboard'),
		data: { locale: 'en', articles: false, features: {}, billingUnknown: true }
	}
}));

afterEach(() => {
	if (shell.collapsed) shell.toggleSidebar();
});

async function mount() {
	await page.viewport(1440, 900);
	await render(AppShellTestHost, {
		props: {
			username: 'ana',
			email: 'ana@example.com',
			sidebar: sidebarDomains((s) => s, { social: socialOff, articles: false, locked: null }),
			social: socialOff,
			trialExpired: false,
			children: createRawSnippet(() => ({ render: () => '<p>A page</p>' }))
		}
	});
}

describe('the sidebar’s search button', () => {
	// A name given beside the words leaves the shortcut's sign out of it (WCAG 2.5.3).
	it.each([
		['open', false],
		['folded', true]
	])('takes its name from its words while the rail is %s', async (_, folded) => {
		await mount();
		if (folded) shell.toggleSidebar();
		const button = document.querySelector<HTMLButtonElement>(
			'.app-sidebar-foot button[aria-keyshortcuts="Meta+K Control+K"]'
		)!;
		await expect.element(button).toHaveAccessibleName('Search and commands');
		expect(button.hasAttribute('aria-label')).toBe(false);
		const words = button.querySelector<HTMLElement>('span:not([aria-hidden])')!;
		await expect.poll(() => words.getBoundingClientRect().width > 1).toBe(!folded);
		const sign = button.querySelector('kbd')!;
		expect(sign.getAttribute('aria-hidden')).toBe('true');
		expect(sign.checkVisibility()).toBe(!folded);
	});
});

// Some pages have a side column of their own, which is a second such landmark.
it('names the sidebar’s landmark', async () => {
	await mount();
	await expect.element(page.getByRole('complementary', { name: 'Sidebar' })).toBeVisible();
});
