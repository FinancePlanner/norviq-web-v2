import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet, type ComponentProps } from 'svelte';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);

import Metric from './Metric.svelte';
import MetricStrip from './MetricStrip.svelte';

type MetricProps = ComponentProps<typeof Metric>;

const metric = (props: MetricProps) => render(Metric, { props }).body;
/** The markup without Svelte's hydration comments: elements, attributes and text. */
const markup = (html: string) => html.replace(/<!--.*?-->/g, '');
/** The text a reader sees: tags and SSR comments dropped. */
const text = (html: string) =>
	markup(html)
		.replace(/<[^>]*>/g, '')
		.replace(/\s+/g, ' ')
		.trim();

describe('Metric', () => {
	// Both strings were rendered by the component before it knew about changes.
	it('keeps its markup when it has only a label and a value', () => {
		expect(markup(metric({ label: 'Cash', value: '€12' }))).toBe(
			'<div class="command-metric"><span class="command-metric-label">Cash</span> <span class="command-metric-value">€12</span></div>'
		);
		expect(markup(metric({ label: 'Gap', value: '€1', sentiment: 'negative' }))).toBe(
			'<div class="command-metric"><span class="command-metric-label">Gap</span> <span class="command-metric-value is-negative">€1</span></div>'
		);
	});

	it('shows a change with its arrow and what it is compared with, and says it in words', () => {
		const out = metric({ label: 'Holders', value: '5,361', delta: -0.0144, basis: 'in Q3' });
		expect(out).toContain('▼');
		expect(text(out)).toContain('−1.4% in Q3');
		expect(text(out)).toContain('down 1.4% in Q3');
	});

	it('shows the caption, and no arrow, when there is no change to give', () => {
		const out = metric({
			label: 'Holders',
			value: '5,361',
			delta: null,
			basis: 'in Q3',
			caption: '2,966 added, 2,395 cut'
		});
		expect(text(out)).toContain('2,966 added, 2,395 cut');
		expect(out).not.toMatch(/[▲▼–]/);
		expect(out).not.toContain('in Q3');
	});

	it('gives the line under the value to the change when there is one', () => {
		const out = metric({
			label: 'Holders',
			value: '5,361',
			delta: 0.02,
			basis: 'in Q3',
			caption: '2,966 added, 2,395 cut'
		});
		expect(text(out)).toContain('up 2.0% in Q3');
		expect(text(out)).not.toContain('2,966 added');
	});

	it('falls back to the caption for a change that is not a number', () => {
		const out = metric({
			label: 'Holders',
			value: '5,361',
			delta: Number.NaN,
			basis: 'in Q3',
			caption: '2,966 added, 2,395 cut'
		});
		expect(text(out)).toContain('2,966 added, 2,395 cut');
	});

	it('takes no change without what it is compared with', () => {
		// @ts-expect-error `delta` requires `basis`
		const props: MetricProps = { label: 'Holders', value: '5,361', delta: 0.02 };
		expect(metric(props)).not.toContain('▲');
	});
});

describe('MetricStrip', () => {
	const children = createRawSnippet(() => ({ render: () => '<b>figures</b>' }));

	it('keeps its markup on a page', () => {
		const out = render(MetricStrip, { props: { children } }).body;
		expect(markup(out)).toBe('<div class="vigil-metric-strip"><b>figures</b></div>');
	});

	it('marks the module form', () => {
		const out = render(MetricStrip, { props: { variant: 'module', children } }).body;
		expect(markup(out)).toMatch(/class="vigil-metric-strip is-module[^"]*"><b>figures<\/b>/);
	});
});
