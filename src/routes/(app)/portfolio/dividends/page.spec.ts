import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);

import Page from './+page.svelte';
import { emptyDividendsViewModel } from '#lib/features/portfolio/analytics/subpages.server.js';

const html = (isPro: boolean, vm: Partial<ReturnType<typeof emptyDividendsViewModel>> = {}) =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the page reads only `data`
	render(Page as any, { props: { data: { isPro, vm: { ...emptyDividendsViewModel(), ...vm } } } })
		.body;

const real = {
	available: true,
	annualProjectedIncome: '€120.00',
	upcoming: [
		{
			symbol: 'ASML',
			exDividendDate: 'Dec 1',
			paymentDate: 'Dec 15',
			amountPerShare: '€1.75',
			projectedTotal: '€17.50'
		}
	]
};

beforeEach(() => {
	state.page.data.locale = 'en';
});

describe('/portfolio/dividends', () => {
	it.each([true, false])('says so, without a figure or an upsell, isPro=%s', (isPro) => {
		const body = html(isPro);
		expect(body).toContain('Dividends are not available yet');
		expect(body).not.toContain('Annual projected income');
		expect(body).not.toContain('No upcoming dividends');
		expect(body).not.toContain('pro-gate');
		expect(body).not.toMatch(/[€$]\s?\d/);
	});

	it('says so in Portuguese', () => {
		state.page.data.locale = 'pt-PT';
		expect(html(true)).toContain('Os dividendos ainda não estão disponíveis');
	});

	it('shows a failed request as a failure', () => {
		const body = html(true, { loadError: true });
		expect(body).toContain('Could not load dividend data');
		expect(body).not.toContain('Dividends are not available yet');
	});

	it('shows real figures to Pro and gates them for free', () => {
		expect(html(true, real)).toContain('€120.00');
		expect(html(true, real)).not.toContain('pro-gate');
		expect(html(false, { available: true })).toContain('pro-gate');
	});
});
