import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import AnalysisTab from './AnalysisTab.svelte';
import { emptyAnalysisTab, emptyDCFBand, type AnalysisTabVM } from './types.js';

vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => Promise<void>>() }));
vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

afterEach(() => document.documentElement.classList.remove('dark'));

const metrics = (count: number) =>
	Array.from({ length: count }, (_, i) => ({
		label: i === 1 ? 'Enterprise value to revenue (TTM)' : `Figure ${i + 1}`,
		value: '$1,234.00',
		hint: '',
		tone: ''
	}));
/** One section for each count of figures. */
const tab = (counts: number[], kpis: number, dcf = false): AnalysisTabVM => ({
	...emptyAnalysisTab(),
	hasData: true,
	kpis: metrics(kpis),
	sections: counts.map((count) => ({
		id: `s${count}`,
		title: `Section ${count}`,
		subtitle: '',
		metrics: metrics(count),
		growthSparklines: []
	})),
	dcfBand: { ...emptyDCFBand(), hasData: dcf }
});
const COUNTS = [1, 2, 3, 4, 5, 6, 7];

/** How many cells stand in each row; it fails when a row leaves room at its end. */
function rows(grid: Element): number[] {
	const inner = grid.getBoundingClientRect();
	const byTop = new Map<number, DOMRect[]>();
	for (const cell of grid.children) {
		const box = cell.getBoundingClientRect();
		const top = Math.round(box.top);
		byTop.set(top, [...(byTop.get(top) ?? []), box]);
	}
	return [...byTop.values()].map((row) => {
		// A border of 1px at each side, and hairlines of 1px between.
		expect(row[0].left - inner.left).toBeLessThan(2);
		expect(inner.right - row.at(-1)!.right).toBeLessThan(2);
		row.slice(1).forEach((box, i) => expect(box.left - row[i].right).toBeLessThan(2));
		return row.length;
	});
}

describe('the figures of the analysis', () => {
	it.each([
		[1440, [[1], [2], [3], [2, 2], [3, 2], [3, 3], [3, 3, 1]], 3],
		[700, [[1], [2], [2, 1], [2, 2], [2, 2, 1], [2, 2, 2], [2, 2, 2, 1]], 2],
		[390, COUNTS.map((count) => Array<number>(count).fill(1)), 2]
	])('leave no cell empty at %i', async (width, expected, atAGlance) => {
		await page.viewport(width, 900);
		for (const count of COUNTS.slice(0, 6)) {
			const view = await render(AnalysisTab, { vm: tab(COUNTS, count) });
			const grids = [...document.querySelectorAll('.fin-analysis-metric-grid')];
			expect(grids.map(rows)).toEqual(expected);
			const glance = rows(document.querySelector('.fin-analysis-kpi-grid')!);
			expect(glance[0]).toBe(Math.min(count, count === 4 ? 2 : atAGlance));
			await view.unmount();
		}
	});

	it('at a glance take the whole row when there is no range beside them', async () => {
		await page.viewport(1440, 900);
		const view = await render(AnalysisTab, { vm: tab([1], 4) });
		const width = (selector: string) =>
			document.querySelector(selector)!.getBoundingClientRect().width;
		expect(width('.fin-analysis-kpi-strip')).toBeCloseTo(width('.fin-analysis'), 0);
		await view.rerender({ vm: tab([1], 4, true) });
		expect(width('.fin-analysis-kpi-strip')).toBeLessThan(width('.fin-analysis') / 2);
	});
});

it('leaves no gap over the ratings when nothing stands there', async () => {
	await page.viewport(1440, 900);
	const consensus = { ...emptyAnalysisTab().consensus, hasData: true, consensus: 'Buy' };
	await render(AnalysisTab, { vm: { ...tab([1], 0), consensus } });
	const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().top;
	expect(top('.fin-analysis-consensus')).toBeCloseTo(top('.fin-analysis'), 0);
});

/** The contrast of an element's text with what is painted behind it, opacity included. */
function contrast(element: Element): number {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const ink = canvas.getContext('2d', { willReadFrequently: true })!;
	const paint = (color: string, alpha: number) => {
		ink.globalAlpha = alpha;
		ink.fillStyle = color;
		ink.fillRect(0, 0, 1, 1);
	};
	const light = () => {
		const [r, g, b] = [...ink.getImageData(0, 0, 1, 1).data].map((v) => {
			const c = v / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const up: Element[] = [];
	for (let e: Element | null = element; e; e = e.parentElement) up.unshift(e);
	let alpha = 1;
	paint(getComputedStyle(document.documentElement).getPropertyValue('--background'), 1);
	for (const e of up) {
		const style = getComputedStyle(e);
		alpha *= Number(style.opacity);
		paint(style.backgroundColor, alpha);
	}
	const behind = light();
	paint(getComputedStyle(element).color, alpha);
	const text = light();
	return (Math.max(behind, text) + 0.05) / (Math.min(behind, text) + 0.05);
}

it.each(['light', 'dark'])(
	'links to its sections in words that can be read (%s)',
	async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await page.viewport(1440, 900);
		await render(AnalysisTab, { vm: tab(COUNTS, 4) });
		const link = document.querySelector('.fin-analysis-nav-link:not(.is-active)')!;
		// The colour changes over a moment.
		const readable = (e: Element) => expect.poll(() => contrast(e)).toBeGreaterThanOrEqual(4.5);
		await readable(link);
		await readable(link.querySelector('.fin-analysis-nav-count')!);
		link.classList.add('is-active');
		await readable(link);
		await readable(link.querySelector('.fin-analysis-nav-count')!);
	}
);

/** Every part of the tab that has words of its own. */
const full = (): AnalysisTabVM => {
	const vm = tab([1], 2, true);
	vm.sections[0].subtitle = 'Compared with the year before';
	vm.sections[0].metrics[0].hint = 'Trailing twelve months';
	vm.sections[0].growthSparklines = [
		{
			label: 'Revenue growth',
			latest: '4.0%',
			tone: '',
			points: [
				{ label: '2025', value: 2 },
				{ label: '2026', value: 4 }
			],
			yearStart: '2025',
			yearEnd: '2026'
		}
	];
	vm.dcfBand = { ...vm.dcfBand, currentLabel: '$10.00', upsideLabel: 'At base case' };
	vm.consensus = {
		...emptyAnalysisTab().consensus,
		hasData: true,
		consensus: 'Buy',
		buckets: [{ label: 'Buy', count: 3 }]
	};
	return vm;
};

it('names each block with its title and puts no label above it', async () => {
	await page.viewport(1440, 900);
	await render(AnalysisTab, { vm: full() });
	for (const name of ['At a glance', 'Fair value range', 'Analyst consensus']) {
		const title = page.getByRole('heading', { level: 2, name });
		await expect.element(title).toHaveClass('nq-panel-title');
		await expect.element(page.getByRole('region', { name })).toBeVisible();
	}
});

it.each(['light', 'dark'])('can be read in its small words (%s)', async (theme) => {
	document.documentElement.classList.toggle('dark', theme === 'dark');
	await page.viewport(1440, 900);
	await render(AnalysisTab, { vm: full() });
	for (const selector of [
		'.fin-analysis-kpi-label',
		'.fin-analysis-dcf-sub',
		'.fin-analysis-dcf-legend p',
		'.fin-dcf-labels span',
		'.fin-consensus-legend-item',
		'.fin-analysis-section-sub',
		'.fin-growth-sparkline-label',
		'.fin-growth-sparkline-years span',
		'.fin-analysis-metric-hint',
		'.fin-analysis-footnote'
	]) {
		const words = document.querySelector(selector)!;
		expect(contrast(words), selector).toBeGreaterThanOrEqual(4.5);
	}
});
