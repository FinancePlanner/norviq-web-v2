import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import EChart from './EChart.svelte';
import { loadECharts } from './loader.js';
import { marketHeatmapWithOptions } from './treemap.js';

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	cleanup();
	await page.viewport(innerWidth, innerHeight);
});

interface Drawn {
	getModel(): {
		getSeriesByIndex(i: number): {
			layoutInfo: { x: number; y: number; width: number; height: number };
		};
	};
}

const tiles = ['Technology', 'Banks', 'Energy', 'Utilities'].flatMap((sector, i) =>
	[1, 2, 3].map((n) => ({
		symbol: `${sector[0]}${n}`,
		sector,
		marketCap: 1e12 / (i * n + 1),
		changePct: n - 2
	}))
);

// The smallest companies stand at the right and at the bottom: what does not fit is lost.
it.each([540, 400])('fills its %s px box and nothing more, at every width', async (height) => {
	const spec = marketHeatmapWithOptions('heat', tiles, { height })!;
	await page.viewport(1440, 900);
	render(EChart, { ...spec });
	const echarts = await loadECharts();
	const box = document.getElementById('heat')!;
	for (const width of [1440, 390, 1024]) {
		await page.viewport(width, 900);
		await expect
			.poll(() => echarts.getInstanceByDom(box)?.getWidth())
			.toBe(Math.round(box.getBoundingClientRect().width));
		const chart = echarts.getInstanceByDom(box) as unknown as Drawn;
		const map = chart.getModel().getSeriesByIndex(0).layoutInfo;
		expect([map.x, map.x + map.width], `across, ${width}`).toEqual([0, box.clientWidth]);
		expect(map.y + map.height, `down, ${width}`).toBe(height);
		// Under the path to the open sector, which is 22 px high.
		expect(map.y, `path, ${width}`).toBe(30);
	}
});
