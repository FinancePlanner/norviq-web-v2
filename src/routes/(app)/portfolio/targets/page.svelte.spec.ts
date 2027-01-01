import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

describe('Price Targets', () => {
	it('lines its card up with the title, one page gap below it', async () => {
		await page.viewport(1440, 900);
		render(Page, { props: { data: { targets: [] }, form: null, params: {} } as never });
		await expect.element(page.getByText('Add Target')).toBeVisible();
		const title = document.querySelector('.app-page-content h1')!.getBoundingClientRect();
		const header = document.querySelector('.app-page-content > header')!.getBoundingClientRect();
		const card = document.querySelector('.nq-panel, .glass-card')!.getBoundingClientRect();
		expect(Math.round(card.left - title.left)).toBe(0);
		expect(Math.round(card.top - header.bottom)).toBe(24);
	});
});
