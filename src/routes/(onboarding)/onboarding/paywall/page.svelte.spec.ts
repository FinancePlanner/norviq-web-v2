import { tick } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';
import type { PageProps } from './$types';

vi.mock('#lib/billing-client.js', () => ({ billingPage: () => () => {} }));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));

/** The forms the browser sends by itself. */
let sent: string[];
function record(event: SubmitEvent) {
	event.preventDefault();
	const form = event.target as HTMLFormElement;
	sent.push(`${form.method} ${form.getAttribute('action')}`);
}
beforeEach(() => {
	sent = [];
	document.addEventListener('submit', record);
});
afterEach(() => document.removeEventListener('submit', record));

test('going on free is sent once', async () => {
	const vm = { revenueCatAPIKey: '', appUserId: '', canWebCheckout: false, appStoreURL: '' };
	const data = { roomy: true, vm: { ...vm, planOptions: [] } } as unknown as PageProps['data'];
	render(Page, { data, form: null, params: {} });
	const button = page.getByRole('button', { name: 'Continue with limited Norviq' });
	await expect.element(button).toBeEnabled();

	const element = button.element() as HTMLButtonElement;
	element.click();
	await expect.element(button).toBeDisabled();
	element.click();
	expect(sent).toEqual(['post /onboarding/paywall/continue']);

	// The first showing of the page can come after the press.
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
	await tick();
	await expect.element(button).toBeDisabled();

	// The browser's Back can show the page as it was left.
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
	await expect.element(button).toBeEnabled();
});
