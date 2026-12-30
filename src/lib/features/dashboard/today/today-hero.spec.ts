import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => void>() }));

import TodayHero from './TodayHero.svelte';
import TodayHeader from './TodayHeader.svelte';
import type { HeroVM } from './types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- one helper for components with different props
const html = (C: any, props: Record<string, unknown>) => render(C, { props }).body;
const url = new URL('https://x.test/dashboard?range=1M&portfolio=p1');

const base: HeroVM = {
	label: 'Portfolio value',
	state: 'ok',
	total: { value: 110, currency: 'EUR' },
	subtotals: [],
	delta: { fraction: 0.1, amount: 10, basis: 'over 1 month' },
	points: [
		{ date: '2026-11-01', value: 100 },
		{ date: '2026-11-15', value: 105 },
		{ date: '2026-12-01', value: 110 }
	],
	asOf: '2026-12-01',
	stale: false,
	chartSummary: 'Portfolio up 10.0% over 1 month',
	note: null
};
const hero = (over: Partial<HeroVM>) =>
	html(TodayHero, { hero: { ...base, ...over }, range: '1M', url });

beforeEach(() => {
	state.page.data.locale = 'en';
});

describe('TodayHero', () => {
	it('ok: total, range control, hidden chart summary, delta', () => {
		const out = hero({});
		expect(out).toContain('€110.00');
		expect(out).toContain('Portfolio value');
		const links = [...out.matchAll(/class="[^"]*segmented-link[^"]*"[^>]*>([^<]+)</g)].map(
			(m) => m[1]
		);
		expect(links).toEqual(['1W', '1M', '3M', '1Y', 'ALL']);
		expect(out).toMatch(/aria-current="page"[^>]*>1M</);
		expect(out).toMatch(/class="[^"]*sr-only[^"]*"[^>]*>Portfolio up 10.0% over 1 month</);
		expect(out).toContain('over 1 month');
		expect(out).toContain('today-hero-chart');
	});

	it('mixed: subtotals, caption, no range control, no chart', () => {
		const out = hero({
			state: 'mixed',
			total: null,
			delta: null,
			points: [],
			subtotals: [
				{ value: 61210.4, currency: 'EUR' },
				{ value: 37630.22, currency: 'USD' }
			]
		});
		expect(out).toContain('€61,210.40 + $37,630.22');
		expect(out).toContain('Not converted. A combined total needs exchange rates (coming).');
		expect(out).not.toContain('segmented-link');
		expect(out).not.toContain('today-hero-chart');
	});

	it('empty: says so, with the live total and no delta', () => {
		const out = hero({ state: 'empty', points: [], delta: null, chartSummary: null });
		expect(out).toContain('No history yet. Your first snapshot is taken tonight.');
		expect(out).toContain('€110.00');
		expect(out).not.toContain('▲');
		expect(out).not.toContain('today-hero-chart');
	});

	it('sparse: points-only chart and no delta', () => {
		const out = hero({ state: 'sparse', delta: null, points: base.points.slice(0, 2) });
		expect(out).toContain('today-hero-chart');
		expect(out).toContain('data-points-only');
		expect(out).not.toContain('▲');
		expect(out).not.toContain('▼');
	});

	it('error: a retry alert, the live total when present', () => {
		const out = hero({ state: 'error', delta: null, points: [], total: null });
		expect(out).toContain('role="alert"');
		expect(out).toContain('Try again');
		expect(out).not.toContain('today-hero-chart');
		expect(hero({ state: 'error', delta: null, points: [] })).toContain('€110.00');
	});

	it('shows the note as one quiet line, also when mixed', () => {
		const note = 'Without BND: it has no price right now';
		const line = new RegExp(`<p class="text-caption text-muted-foreground[^"]*">${note}<`);
		expect(hero({ note, delta: null })).toMatch(line);
		expect(hero({ note, state: 'mixed', total: null, delta: null, points: [] })).toMatch(line);
		const mixed = hero({ note, state: 'mixed', total: null, delta: null, points: [] });
		expect(mixed.indexOf(note)).toBeGreaterThan(mixed.indexOf('Not converted.'));
		expect(hero({})).not.toContain('Without');
	});

	it('stale: as-of caption, no delta, no chart line', () => {
		const out = hero({ stale: true, delta: null, points: [], asOf: '2026-12-02' });
		expect(out).toContain('vigil-as-of');
		expect(out).not.toContain('▲');
		expect(out).not.toContain('today-hero-chart');
	});
});

describe('TodayHeader', () => {
	it('greeting h1 and summary', () => {
		const out = html(TodayHeader, { greeting: 'Good morning', summary: 'Up 1% today', asOf: null });
		expect(out).toMatch(/<h1[^>]*>Good morning<\/h1>/);
		expect(out).toContain('Up 1% today');
	});

	it('renders no empty <p> when the summary is null', () => {
		const out = html(TodayHeader, { greeting: 'Good morning', summary: null, asOf: null });
		expect(out).not.toContain('<p');
	});

	it('shows AsOf when given a date', () => {
		expect(html(TodayHeader, { greeting: 'Hi', summary: null, asOf: '2026-12-01' })).toContain(
			'vigil-as-of'
		);
	});
});
