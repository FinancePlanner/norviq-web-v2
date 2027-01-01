import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../layout.css';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const run = {
	assumptions: { baseCurrency: 'EUR' },
	startingValue: 20000,
	timeline: [
		{
			month: 12,
			monthlyIncome: 3100,
			monthlySpending: 1500,
			bands: [10, 50, 90].map((percentile) => ({ percentile, value: percentile * 1000 }))
		}
	]
};

describe('Net worth forecast', () => {
	it('keeps the projection columns apart on a phone', async () => {
		await page.viewport(390, 900);
		const vm = { error: '', portfolios: [], editing: null, defaults: null, forecasts: [], run };
		render(Page, { props: { data: { vm }, form: null, params: {} } } as never);
		await expect.element(page.getByText('Latest projection')).toBeVisible();
		// From where one figure ends to where the next one starts.
		const text = (cell: Element) => {
			const range = document.createRange();
			range.selectNodeContents(cell);
			return range.getBoundingClientRect();
		};
		const rows = Array.from(document.querySelectorAll('tr')) as unknown as HTMLTableRowElement[];
		const room = rows.flatMap((row) =>
			Array.from(row.cells as unknown as Iterable<Element>)
				.slice(1)
				.map((cell, i) => text(cell).left - text(row.cells[i] as unknown as Element).right)
		);
		expect(room.length).toBeGreaterThan(5);
		expect(Math.min(...room)).toBeGreaterThanOrEqual(12);
	});
});
