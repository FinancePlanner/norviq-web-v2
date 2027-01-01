import { afterEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { capture } from '#lib/analytics/index.js';
import { subscriptionVM } from '#lib/features/settings-admin/subscription.js';
import Page from './+page.svelte';
import type { PageProps } from './$types';

vi.mock('#lib/analytics/index.js', () => ({
	capture: vi.fn<() => void>(),
	reportClientError: vi.fn<() => void>()
}));
vi.mock('#lib/billing-client.js', () => ({ billingPage: () => () => {} }));
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => Promise<void>>() }));
vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));

afterEach(() => vi.restoreAllMocks());

test('a restore that was led to another page restored nothing', async () => {
	const answer = new Response('<!doctype html>');
	Object.defineProperty(answer, 'redirected', { value: true });
	vi.spyOn(window, 'fetch').mockResolvedValue(answer);

	const config = { iosAppStoreURL: '', revenueCatWebAPIKey: '' };
	const vm = subscriptionVM(
		config as Parameters<typeof subscriptionVM>[0],
		'user',
		null,
		new URLSearchParams()
	);
	render(Page, { data: { vm } as unknown as PageProps['data'], form: null, params: {} });
	await page.getByRole('button', { name: 'Restore purchases' }).click();

	await expect.element(page.getByText('Could not restore purchases.')).toBeVisible();
	await expect.element(page.getByText('Purchases restored.')).not.toBeInTheDocument();
	expect(capture).not.toHaveBeenCalled();
});
