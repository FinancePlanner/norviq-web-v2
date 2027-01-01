import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../layout.css';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	await page.viewport(innerWidth, innerHeight);
});

const selected = {
	id: 'p1',
	name: 'Main Portfolio',
	purpose: 'investing',
	ownership: 'personal',
	mode: 'actual',
	baseCurrency: 'USD',
	capabilities: { canEdit: true, canArchive: false }
};
const data = {
	portfolios: [selected],
	selected,
	cash: [
		{
			id: 'c1',
			label: 'Broker cash',
			currency: 'USD',
			balance: 12.5,
			asOf: '2026-10-29T00:00:00.000Z'
		}
	],
	members: [],
	invitations: [{ id: 'i1', email: 'someone@example.com', expiresAt: '2026-11-30T00:00:00.000Z' }],
	pilotFollows: [],
	pilotsEnabled: false,
	isPro: true,
	notice: '',
	error: ''
};
const show = () => render(Page, { props: { data, form: null, params: {} } as never });

describe('Portfolios', () => {
	it('writes cash and dates for a reader', async () => {
		show();
		await expect.element(page.getByText('$12.50')).toBeVisible();
		await expect.element(page.getByText('As of 29 Oct 2026')).toBeVisible();
		await expect
			.element(page.getByText('Expires 30 Nov 2026, 12:00 AM UTC'))
			.toBeVisible();
	});

	it.each([390, 1440])(
		'gives the actions of the shown portfolio one height, %ipx',
		async (width) => {
			await page.viewport(width, 900);
			show();
			await expect.element(page.getByRole('link', { name: 'Open holdings' })).toBeVisible();
			const height = (el: Element) => el.getBoundingClientRect().height;
			const copy = height(page.getByRole('button', { name: 'Create what-if copy' }).element());
			for (const name of ['Open holdings', 'Import from broker', 'Rebalancing'])
				expect(height(page.getByRole('link', { name }).element())).toBe(copy);
		}
	);

	it.each([
		['America/New_York', 'Expires 29 Nov 2026, 7:00 PM'],
		['Europe/Athens', 'Expires 30 Nov 2026, 2:00 AM']
	])('says when an invitation expires, in %s', async (timezone, written) => {
		render(Page, { props: { data: { ...data, timezone }, form: null, params: {} } as never });
		await expect.element(page.getByText(written)).toBeVisible();
		// A cash balance is as of a day, wherever it is read.
		await expect.element(page.getByText('As of 29 Oct 2026')).toBeVisible();
	});
});
