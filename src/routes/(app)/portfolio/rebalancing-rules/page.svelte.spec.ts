import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const preview = {
	portfolioValue: 17865.43,
	currency: 'EUR',
	maximumDrift: 0.1,
	warnings: [],
	trades: [{ symbol: 'VTI', action: 'buy', currentWeight: 0.5, targetWeight: 0.6, amount: 1200 }]
};
const vm = {
	selectedID: 'p1',
	portfolios: [{ id: 'p1', name: 'Main Portfolio' }],
	policy: null,
	preview,
	events: [
		{
			id: 'e1',
			status: 'confirmed',
			createdAt: '2026-12-01T00:00:00.000Z',
			preview: { portfolioValue: 17000, currency: 'EUR', maximumDrift: 0.05 }
		}
	],
	error: ''
};

describe('Rebalancing rules', () => {
	it('writes every amount and date for a reader', async () => {
		render(Page, { props: { data: { vm }, form: null, params: {} } as never });
		await expect.element(page.getByText('Review draft')).toBeVisible();
		const text = document.body.textContent;
		for (const written of ['€17,865.43', '€1,200.00', '1 Dec 2026, 12:00\u00a0AM UTC, €17,000.00'])
			expect(text).toContain(written);
		expect(text).not.toMatch(/EUR \d|\d{4}-\d{2}-\d{2}T/);
	});

	it.each([
		['America/New_York', '30 Nov 2026, 7:00\u00a0PM'],
		['Europe/Athens', '1 Dec 2026, 2:00\u00a0AM']
	])('says when an event happened, in %s', async (timezone, written) => {
		render(Page, { props: { data: { vm, timezone }, form: null, params: {} } as never });
		await expect.element(page.getByText('Review draft')).toBeVisible();
		expect(document.body.textContent).toContain(written + ', €17,000.00');
	});
});
