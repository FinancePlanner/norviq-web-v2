import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../../routes/layout.css';
import golden from '../__fixtures__/assistant_chart_turn.golden.json';
import type { AssistantChartRow, MessageRow } from '../types.js';
import { load } from '../chart-card.js';
import ChartCard from './ChartCard.svelte';
import Message from './Message.svelte';

const chart = golden.message.chart as AssistantChartRow;
const [revenue, margin] = chart.panels;
const row: MessageRow = {
	id: 'm1',
	role: 'assistant',
	content: 'Short answer.',
	createdAt: '09:30',
	caption: ''
};
const columns = () =>
	getComputedStyle(document.querySelector('.q-chart-panels')!).gridTemplateColumns.split(' ')
		.length;

vi.mock('../chart-card.js', { spy: true });

const settled = () =>
	new Promise<void>((done) => {
		setTimeout(done, 700);
	});

/** The first chart of a run loads ECharts, which takes longer than the default second on a busy machine. */
const drawn = (container: Element) =>
	expect.poll(() => container.querySelector('canvas'), { timeout: 10_000 }).not.toBeNull();

describe('ChartCard', () => {
	beforeEach(() => page.viewport(1200, 900));

	it('shows the title, range, panels and source', async () => {
		render(ChartCard, { chart });
		await expect
			.element(page.getByRole('heading', { level: 3, name: 'Apple vs Microsoft' }))
			.toBeVisible();
		await expect.element(page.getByText('Annual reports')).toBeVisible();
		await expect.element(page.getByText('FY2022 – FY2024')).toBeVisible();
		await expect
			.element(page.getByRole('heading', { level: 4 }).nth(0))
			.toHaveTextContent('Revenue');
		await expect.element(page.getByText('Source: FMP · Norviq')).toBeVisible();
		await expect.element(page.getByText('VOO: data unavailable on our plan')).toBeVisible();
	});

	it('shows the headline of a one-company panel, and a legend row per company otherwise', async () => {
		const series = [revenue.series[0], { ...revenue.series[1], latest: undefined }];
		render(ChartCard, { chart: { ...chart, panels: [{ ...revenue, series }, margin] } });
		await expect.element(page.getByText('46.2%')).toBeVisible();
		await expect.element(page.getByText('AAPL · Gross Profit Margin · FY2024')).toBeVisible();
		const rows = page.getByRole('listitem');
		await expect.element(rows.nth(0)).toHaveTextContent(/AAPL\s*\$391\.04B/);
		await expect.element(rows.nth(1)).toHaveTextContent(/MSFT\s*—/);
		expect(rows.elements()).toHaveLength(2);
	});

	it('names each chart for a screen reader', async () => {
		render(ChartCard, { chart });
		await expect
			.element(page.getByRole('img', { name: /^Revenue\. AAPL: FY2022 \$394\.33B/ }))
			.toBeInTheDocument();
	});

	it('renders text from the payload as text, in the card and in the tooltip', async () => {
		const evil = '<img src=x onerror="window.injected = 1">';
		const panel = {
			...revenue,
			title: evil,
			periods: [evil, 'FY2023', 'FY2024'],
			series: [{ ...revenue.series[0], symbol: evil }, revenue.series[1]]
		};
		const { container } = await render(ChartCard, {
			chart: {
				...chart,
				title: evil,
				subtitle: evil,
				footnote: evil,
				source: evil,
				panels: [panel]
			}
		});
		await drawn(container);
		const canvas = container.querySelector('canvas')!;
		const box = canvas.getBoundingClientRect();
		const at = { bubbles: true, clientX: box.left + box.width * 0.28, clientY: box.top + 60 };
		await expect
			.poll(() => {
				canvas.dispatchEvent(new MouseEvent('mousemove', at));
				return container.querySelector('.q-chart-panels')!.textContent;
			})
			.toContain('$394.33B');
		const tip = [...container.querySelectorAll('div')].find(
			(d) => d.style.position === 'absolute' && d.textContent.includes('$394.33B')
		)!;
		// The period heads the tooltip and both companies are in it.
		expect(tip.textContent).toContain(evil);
		expect(tip.textContent).toContain('MSFT');
		expect(container.querySelector('img')).toBeNull();
		expect((window as { injected?: number }).injected).toBeUndefined();
	});

	it('keeps the hovered mark drawn', async () => {
		// ECharts lightens a hovered mark's colour. It cannot parse the theme's oklch
		// ink, and drew the mark in no colour at all.
		const { container } = await render(ChartCard, { chart: { ...chart, panels: [margin] } });
		container.style.width = '480px';
		await drawn(container);
		const canvas = container.querySelector('canvas')!;
		const ink = () => {
			const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
			let count = 0;
			for (let i = 0; i < data.length; i += 4) if (data[i] < 40 && data[i + 3] > 200) count++;
			return count;
		};
		// The whole line is drawn once the entrance animation ends.
		await settled();
		const before = ink();
		expect(before).toBeGreaterThan(200);
		const box = canvas.getBoundingClientRect();
		const at = { bubbles: true, clientX: box.left + box.width / 2, clientY: box.top + 60 };
		canvas.dispatchEvent(new MouseEvent('mousemove', at));
		await expect.poll(() => container.textContent).toContain('44.1%');
		await settled();
		expect(ink()).toBeGreaterThan(before * 0.9);
	});

	it('lays panels out by the width of the card, not of the window', async () => {
		const panels = [revenue, margin, revenue, margin];
		const { container } = await render(ChartCard, { chart: { ...chart, panels } });
		for (const [width, count] of [
			[900, 3],
			[640, 2],
			[300, 1]
		]) {
			container.style.width = `${width}px`;
			expect(columns()).toBe(count);
			// The canvases follow on the next resize observation.
			await expect.poll(() => container.scrollWidth).toBeLessThanOrEqual(width);
		}
	});

	it('gives a single panel the full width', async () => {
		const { container } = await render(ChartCard, { chart: { ...chart, panels: [margin] } });
		container.style.width = '900px';
		const card = container.querySelector('.q-chart')!.getBoundingClientRect();
		const panel = container.querySelector('.q-chart-panel')!.getBoundingClientRect();
		expect(panel.width).toBe(card.width);
	});
});

describe('Message', () => {
	it('adds nothing to a message without a chart', async () => {
		const { container } = await render(Message, { message: row, onreply: () => {} });
		await expect.element(page.getByText('Short answer.')).toBeVisible();
		expect(container.querySelector('.q-chart, .q-chart-wait')).toBeNull();
		const bubble = container.querySelector('.muse-bubble')!.getBoundingClientRect();
		expect(bubble.width).toBeLessThan(200);
	});

	it('keeps the drawn chart when the conversation reloads after another turn', async () => {
		const onreply = () => {};
		const { container, rerender } = await render(Message, { message: { ...row, chart }, onreply });
		await drawn(container);
		await settled();
		await settled();
		const canvases = [...container.querySelectorAll('canvas')];
		expect(canvases).toHaveLength(chart.panels.length);
		const picture = () => canvases.map((c) => c.toDataURL()).join();
		const finished = picture();
		let waited = false;
		const observer = new MutationObserver(() => {
			waited ||= container.querySelector('.q-chart-wait') !== null;
		});
		observer.observe(container, { childList: true, subtree: true });
		await rerender({ message: { ...row, chart: structuredClone(chart) }, onreply });
		// Not even the entrance animation runs again: every frame shows the finished chart.
		let redrawn = false;
		for (let frame = 0; frame < 20; frame++) {
			await new Promise(requestAnimationFrame);
			redrawn ||= picture() !== finished;
		}
		expect(redrawn).toBe(false);
		observer.disconnect();
		expect(waited).toBe(false);
		expect([...container.querySelectorAll('canvas')]).toEqual(canvases);
	});

	it('keeps the answer when the chart card cannot load', async () => {
		vi.mocked(load).mockRejectedValueOnce(new Error('chunk gone'));
		const { container } = await render(Message, {
			message: { ...row, chart },
			onreply: () => {}
		});
		await expect.poll(() => container.querySelector('.q-chart-wait')).toBeNull();
		expect(vi.mocked(load)).toHaveBeenCalled();
		expect(container.querySelector('.q-chart')).toBeNull();
		await expect.element(page.getByText('Short answer.')).toBeVisible();
	});

	it.each([
		['phone', 358],
		['desktop', 700]
	])('holds the space of the chart while it loads, at %s width', async (_, width) => {
		await page.viewport(1200, 900);
		const host = document.createElement('div');
		host.style.width = `${width}px`;
		document.body.appendChild(host);
		render(Message, { message: { ...row, chart }, onreply: () => {} }, { baseElement: host });
		const waiting = host.querySelector('.q-chart-wait')!.getBoundingClientRect();
		await expect.element(page.getByText('Source: FMP · Norviq')).toBeVisible();
		const card = host.querySelector('.q-chart')!.getBoundingClientRect();
		// A short answer must not shrink the bubble around the chart.
		expect(card.width).toBeGreaterThan(width * 0.8);
		expect(Math.abs(card.height - waiting.height)).toBeLessThan(40);
		host.remove();
	});
});
