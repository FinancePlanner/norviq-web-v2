import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { zone } from '#lib/features/stock/cadence/fixtures.js';
import CadenceZonesList from './CadenceZonesList.svelte';
import { cadenceZonesModel } from './model.js';
import type { CadenceZonesVM } from './load.server.js';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const ok = (items: Parameters<typeof cadenceZonesModel>[0]): CadenceZonesVM => ({
	state: 'ok',
	model: cadenceZonesModel(items)
});
const html = (vm: CadenceZonesVM, scope: 'holdings' | 'watchlist' = 'holdings') =>
	render(CadenceZonesList, { props: { vm, scope, locale: 'en' } }).body;

describe('CadenceZonesList', () => {
	const grouped = ok([
		{
			symbol: 'GLD',
			status: 'ready',
			confirmed: zone({ cappedZone: 'x2' }),
			forming: zone({ cappedZone: 'x4', close: 1234.5 })
		},
		{
			symbol: 'STD',
			status: 'ready',
			confirmed: null,
			forming: zone({ cappedZone: 'steady', basis: 'valuation' })
		},
		{ symbol: 'NEW', status: 'pending', confirmed: null, forming: null }
	]);

	it('draws a section per zone, gold first, each row linking to the stock tab', () => {
		const body = html(grouped);
		expect(body.indexOf('data-zone="x4"')).toBeGreaterThan(-1);
		expect(body.indexOf('data-zone="x4"')).toBeLessThan(body.indexOf('data-zone="steady"'));
		expect(body).toMatch(/class="[^"]*cadence-golden[^"]*"[^>]*data-zone="x4"/);
		expect(body).not.toMatch(/class="[^"]*cadence-golden[^"]*"[^>]*data-zone="steady"/);
		expect(body).toContain('href="/portfolio/GLD/cadence"');
		expect(body).toContain('aria-label="4x, 1 stock"');
	});

	it('shows the plain price, the lens and last month when it differs', () => {
		const body = html(grouped);
		expect(body).toContain('1,234.50');
		expect(body).toContain('Based on price trend · Last month closed in 2x');
		expect(body).toContain('On valuation');
	});

	it('lists symbols without a reading apart', () => {
		const body = html(grouped);
		expect(body).toContain('Waiting for a reading');
		expect(body).toContain('href="/portfolio/NEW/cadence"');
	});

	it('has an empty state for each list', () => {
		expect(html(ok([]), 'holdings')).toContain('No holdings yet');
		expect(html(ok([]), 'watchlist')).toContain('Your watchlist is empty');
	});

	it('says Cadence is off instead of failing when the API answers 404', () => {
		const body = html({ state: 'off', model: null });
		expect(body).toContain('cadence-zones-off');
		expect(body).not.toContain('role="alert"');
	});

	it('offers a retry on the same list after an error', () => {
		const body = html({ state: 'error', model: null }, 'watchlist');
		expect(body).toContain("Couldn't load Cadence");
		// A same-URL link does not rerun the load in the client router: reload the page.
		expect(body).toMatch(/href="\/cadence\?scope=watchlist"[^>]*data-sveltekit-reload/);
	});
});
