import { expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../layout.css';
import Page from './+page.svelte';

const show = (open: boolean) =>
	render(Page, {
		data: {
			open,
			vm: {
				category: 'stock',
				buyDate: '2027-01-15',
				rows: [{ symbol: 'AAPL', shares: '1', buyPrice: '10' }],
				error: '',
				added: false
			}
		},
		form: null
	} as never);

test('is the third of four parts in onboarding, and only there', async () => {
	const first = await show(true);
	await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
	await expect
		.element(page.getByRole('link', { name: 'Back' }))
		.toHaveAttribute('href', '/onboarding/import');
	await first.unmount();
	await show(false);
	await expect.element(page.getByRole('link', { name: 'Back' })).toBeVisible();
	expect(page.getByRole('progressbar').elements()).toHaveLength(0);
});
