import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => void>() }));

import type { DataMeta } from '#lib/data-meta.js';
import * as vigil from './index.js';
import * as intelligence from './intelligence.js';

const meta: DataMeta = {
	source: 'Sample source',
	asOf: '2026-09-30',
	updatedAt: '2026-12-30T01:00:00Z',
	cadence: 'quarterly',
	stale: false
};
const snippet = (html: string) => createRawSnippet(() => ({ render: () => html }));
const parts = {
	tabs: snippet('<nav>the tabs</nav>'),
	badge: { text: 'the badge', tone: 'info' },
	insight: 'the insight',
	metrics: [
		{ label: 'Holders', value: '5,361', delta: 0.0144, basis: 'in Q3' },
		{ label: 'Shares held', value: '61.7%', delta: -0.02, basis: 'in Q3' },
		{ label: 'Top ten', value: '28.1%', caption: 'of all shares' }
	],
	children: snippet('<table><tbody><tr><td>the body</td></tr></tbody></table>')
} satisfies Partial<intelligence.ModuleProps>;

/** The markup without Svelte's hydration comments. */
const html = (props: Partial<intelligence.ModuleProps> = {}) =>
	render(intelligence.Module, { props: { title: 'Who owns it', ...props } }).body.replace(
		/<!--.*?-->/g,
		''
	);
/** The text a reader sees. */
const text = (markup: string) =>
	markup
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

const states: intelligence.ModuleState[] = [
	{ kind: 'ready' },
	{ kind: 'loading' },
	{ kind: 'empty', message: 'No fund has reported this stock yet.' },
	{ kind: 'filtered', onClear: () => {} },
	{ kind: 'error', message: 'Could not load the holders.' },
	{ kind: 'pro', benefit: 'See every fund that holds this stock.' }
];
const notReady = states.filter((state) => state.kind !== 'ready');

beforeEach(() => {
	app.page.data.locale = 'en';
});

it('is not in the file that nearly every page loads', () => {
	expect(Object.keys(intelligence)).toContain('Module');
	expect(Object.keys(intelligence).filter((name) => name in vigil)).toEqual([]);
});

describe('Module', () => {
	it('labels its section by an h2, and keeps the code out of it', () => {
		const out = html({ code: 'SECT' });
		const heading = /<h2[^>]*\bid="([^"]+)"[^>]*>([^<]*)<\/h2>/.exec(out);
		expect(heading?.[2]).toBe('Who owns it');
		expect(out).toMatch(new RegExp(`<section[^>]*aria-labelledby="${heading?.[1]}"`));
		expect(out).toMatch(/<span[^>]*aria-hidden="true"[^>]*>SECT<\/span>/);
	});

	it('gives two modules on one page their own heading ids', () => {
		const { body } = render(intelligence.Module, { props: { title: 'A' }, idPrefix: 'a' });
		const other = render(intelligence.Module, { props: { title: 'A' }, idPrefix: 'b' }).body;
		const id = (out: string) => /<h2[^>]*\bid="([^"]+)"/.exec(out)?.[1];
		expect(id(body)).toBeTruthy();
		expect(id(body)).not.toBe(id(other));
	});

	it('reads in order: title, tabs, badge, insight, figures, body, source', () => {
		const out = text(html({ ...parts, meta }));
		const places = [
			'Who owns it',
			'the tabs',
			'the badge',
			'the insight',
			'Holders',
			'the body',
			'Sample source'
		].map((part) => out.indexOf(part));
		expect(places).not.toContain(-1);
		expect(places).toEqual(places.toSorted((a, b) => a - b));
	});

	it('leaves nothing behind for the parts it does not have', () => {
		const out = html();
		expect(text(out)).toBe('Who owns it');
		expect(out).not.toContain('nq-module-code');
		expect(out).not.toContain('nq-module-actions');
		expect(out).not.toContain('vigil-source');
		expect(out.match(/<(div|p|span|nav)\b/g)).toEqual(['<div', '<p']); // the header, the status
	});

	it('draws no empty strip for an empty list of figures', () => {
		expect(html({ metrics: [] })).not.toContain('vigil-metric-strip');
	});

	it('puts its own actions before a link that opens the module full screen', () => {
		const out = html({ expandHref: '/markets/x', actions: snippet('<button>Share</button>') });
		const link = out.indexOf('<a href="/markets/x"');
		expect(out.slice(link, out.indexOf('</a>'))).toContain(
			'aria-label="Open Who owns it full screen"'
		);
		expect(out.indexOf('Share')).toBeGreaterThan(-1);
		expect(link).toBeGreaterThan(out.indexOf('Share'));
	});

	it('asks the grid for a medium span unless told otherwise', () => {
		expect(html()).toMatch(/<section class="[^"]*\bis-medium\b/);
		expect(html({ span: 'large' })).toMatch(/<section class="[^"]*\bis-large\b/);
	});

	it('holds a minimum height in every state', () => {
		for (const state of states)
			expect(html({ state, minHeight: '20rem' })).toMatch(/<section[^>]*min-height: ?20rem/);
	});

	it.each(states)('$kind: shows the title, and the body only when ready', (state) => {
		const out = html({ ...parts, state });
		expect(out).toMatch(/<h2[^>]*>Who owns it<\/h2>/);
		expect(out.includes('the body')).toBe(state.kind === 'ready');
	});

	it.each(notReady)('$kind: shows no badge, insight or figures', (state) => {
		const out = html({ ...parts, state });
		expect(out).not.toContain('the badge');
		expect(out).not.toContain('the insight');
		expect(out).not.toContain('5,361');
	});

	// A tab that is empty or failed must not trap the reader in it.
	it.each(states)('$kind: keeps the tabs, except behind Pro', (state) => {
		expect(html({ ...parts, state }).includes('the tabs')).toBe(state.kind !== 'pro');
	});

	it('keeps the place on the page, and the focus, when a tab is pressed', () => {
		expect(html(parts)).toMatch(
			/<div class="nq-module-tabs[^"]*" data-sveltekit-reset="false">[^]{0,20}<nav>the tabs/
		);
	});

	it('is busy, with a skeleton, only while loading', () => {
		const out = html({ state: { kind: 'loading' } });
		expect(out).toMatch(/<div[^>]*aria-busy="true"[^>]*><div class="skeleton-block/);
		// Not the whole section: a screen reader may hold back what a busy part says.
		expect(out).not.toMatch(/<section[^>]*aria-busy/);
		expect(html()).not.toMatch(/aria-busy|skeleton-block/);
	});

	it.each(states)('$kind: starts with one polite, silent status', (state) => {
		const out = html({ state, meta });
		expect(out.match(/role="[^"]*"/g)).toEqual(['role="status"']);
		expect(out).toMatch(/<p class="sr-only" role="status">\s*<\/p>/);
	});

	it('says why it is empty, and offers the action when there is one', () => {
		const message = 'No fund has reported this stock yet.';
		const plain = html({ state: { kind: 'empty', message } });
		expect(plain).toContain(message);
		expect(plain).not.toContain('<a');
		expect(
			html({
				state: { kind: 'empty', message, actionLabel: 'Find a stock', actionHref: '/stocks' }
			})
		).toMatch(/<a[^>]*href="\/stocks"[^>]*>Find a stock<\/a>/);
	});

	it('says that a filter hid everything, and offers to clear it', () => {
		const out = html({ state: { kind: 'filtered', onClear: () => {} } });
		expect(out).toContain('Nothing matches');
		expect(out).toContain('type="button"');
		expect(out).toContain('>Clear filters</button>');
	});

	it('shows what failed, and offers to try again', () => {
		const out = html({ state: { kind: 'error', message: 'Could not load the holders.' } });
		expect(out).toContain('Could not load the holders.');
		expect(out).toContain('>Try again</button>');
	});

	it('shows the benefit of Pro and the way to the plans', () => {
		const out = html({ state: { kind: 'pro', benefit: 'See every fund.' } });
		expect(out).toContain('See every fund.');
		expect(out).toMatch(/<a href="\/settings\/subscription"[^\n]*>See plans<\/a>/);
	});

	it('withholds every change and the insight from stale data, and keeps the rest', () => {
		const metrics = [
			{ label: 'Holders', value: '5,361', delta: 0.0144, basis: 'in Q3', caption: 'all funds' },
			...parts.metrics.slice(1)
		];
		const { badge, insight } = parts;
		const fresh = html({ metrics, badge, insight, meta });
		expect(fresh).toContain('▲');
		expect(fresh).toContain('▼');
		expect(fresh).toContain('1.4%');
		expect(fresh).toContain('the insight');

		const stale = html({ metrics, badge, insight, meta: { ...meta, stale: true } });
		for (const value of ['5,361', '61.7%', '28.1%', 'of all shares', 'all funds', 'the badge'])
			expect(stale).toContain(value);
		expect(stale).not.toMatch(/[▲▼]|1\.4%|2\.0%|in Q3|the insight/);
		expect(stale).toContain('Out of date');
	});

	it('leaves no empty row for the insight of stale data', () => {
		const props = { insight: 'the insight', meta: { ...meta, stale: true } };
		expect(html(props)).not.toContain('nq-module-summary');
	});

	it('speaks Portuguese', () => {
		app.page.data.locale = 'pt-PT';
		const out = html({ state: { kind: 'filtered', onClear: () => {} }, expandHref: '/x' });
		expect(out).toContain('Nada corresponde');
		expect(out).toContain('Limpar filtros');
		expect(out).toContain('aria-label="Abrir Who owns it em ecrã completo"');
	});
});

describe('RegimeBadge', () => {
	it.each(['flat', 'info', 'warning'] as const)('marks the %s tone', (tone) => {
		const out = render(intelligence.RegimeBadge, { props: { text: 'Normal', tone } }).body;
		expect(out).toMatch(new RegExp(`<span class="[^"]*\\bis-${tone}\\b[^"]*">Normal</span>`));
	});
});

describe('InsightLine', () => {
	it('is one paragraph of plain text', () => {
		const out = render(intelligence.InsightLine, {
			props: { text: 'Funds hold <most> of it.' }
		}).body;
		expect(out).toMatch(/<p[^>]*>Funds hold &lt;most(>|&gt;) of it\.<\/p>/);
	});
});
