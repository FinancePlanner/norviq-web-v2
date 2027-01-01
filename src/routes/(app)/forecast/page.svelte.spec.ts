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
		const rows = Array.from(document.querySelectorAll('tr'));
		const room = rows.flatMap((row) =>
			Array.from(row.cells as unknown as Iterable<Element>)
				.slice(1)
				.map((cell, i) => text(cell).left - text(row.cells[i] as unknown as Element).right)
		);
		expect(room.length).toBeGreaterThan(5);
		expect(Math.min(...room)).toBeGreaterThanOrEqual(12);
	});

	it('writes "Cancel editing" in ink, not gold, also under the pointer', async () => {
		const editing = {
			id: 'f1',
			name: 'Base',
			portfolioListId: '',
			baseCurrency: 'EUR',
			horizonMonths: 12,
			pathCount: 1000,
			includeCash: true,
			includeCrypto: false
		};
		const vm = { error: '', portfolios: [], editing, defaults: null, forecasts: [], run: null };
		for (const theme of ['light', 'dark']) {
			document.documentElement.classList.toggle('dark', theme === 'dark');
			const view = await render(Page, {
				props: { data: { vm }, form: null, params: {} }
			} as never);
			const cancel = page.getByRole('link', { name: 'Cancel editing' });
			await expect.element(cancel).toBeVisible();
			const ink = () => getComputedStyle(document.body).color;
			expect(getComputedStyle(cancel.element()).color).toBe(ink());
			await cancel.hover();
			await new Promise((done) => {
				setTimeout(done, 400);
			});
			const hovered = getComputedStyle(cancel.element());
			const canvas = document.createElement('canvas').getContext('2d')!;
			const light = (...layers: string[]) => {
				for (const colour of layers) {
					canvas.fillStyle = colour;
					canvas.fillRect(0, 0, 1, 1);
				}
				const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) =>
					v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
				);
				return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
			};
			const under = [getComputedStyle(document.body).backgroundColor];
			const back = light(...under, hovered.backgroundColor);
			const front = light(...under, hovered.backgroundColor, hovered.color);
			expect(Math.max(back, front) / Math.min(back, front)).toBeGreaterThanOrEqual(4.5);
			await view.unmount();
		}
		document.documentElement.classList.remove('dark');
	});
});
