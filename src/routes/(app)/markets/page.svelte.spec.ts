import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { OverviewVM } from '#lib/features/insights/markets/types.js';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({
	page: { url: new URL('http://localhost/markets'), data: { locale: 'en' } }
}));
vi.mock('$app/state', () => app);

const overview: OverviewVM = {
	indices: [],
	heatmapTiles: [
		{ symbol: 'AAPL', name: 'Apple', sector: 'Tech', marketCap: 2, changePct: 1 },
		{ symbol: 'JPM', name: 'JPMorgan', sector: 'Banks', marketCap: 1, changePct: -1 }
	],
	gainers: [{ symbol: 'NOW', name: 'ServiceNow', price: '1', change: '+1%', changePct: 1 }],
	losers: [],
	asOf: ''
};
const mood = { score: 62, band: 'Greed', asOf: '24 Dec 2026', comparisons: [], inputs: [] };

async function shareable(over: Partial<OverviewVM>, withMood = true) {
	const data = {
		mood: Promise.resolve(withMood ? mood : null),
		overview: Promise.resolve({ ...overview, ...over }),
		headlines: Promise.resolve([])
	};
	const screen = await render(Page, { data } as never);
	await expect.element(screen.getByRole('heading', { name: 'Top gainers' })).toBeVisible();
	return [...screen.container.querySelectorAll<HTMLElement>('[data-market-share]')].map(
		(b) => b.dataset.marketShare
	);
}

it('offers each card as an image, and says which companies the movers image covers', async () => {
	expect(await shareable({})).toEqual(['mood', 'heatmap', 'movers']);
	expect(document.body.textContent).toContain('among the 150 largest US companies');
});

// The movers image is drawn from the heat map's prices.
it('offers only what can be drawn', async () => {
	expect(await shareable({ heatmapTiles: [] })).toEqual(['mood']);
});

it('offers no mood image without a reading', async () => {
	expect(await shareable({}, false)).toEqual(['heatmap', 'movers']);
});
