import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);

import type { DataMeta } from '#lib/data-meta.js';
import SourceFooter from './SourceFooter.svelte';

const meta: DataMeta = {
	source: 'SEC filings (13F)',
	asOf: '2026-09-30',
	updatedAt: '2026-12-30T01:00:00Z',
	cadence: 'quarterly',
	stale: false
};
const footer = (over: Partial<DataMeta> = {}) =>
	render(SourceFooter, { props: { meta: { ...meta, ...over } } }).body;
/** The text a reader sees: tags and SSR comments dropped. */
const text = (html: string) =>
	html
		.replace(/<!--.*?-->|<[^>]*>/g, '')
		.replace(/\s+/g, ' ')
		.trim();

beforeEach(() => {
	state.page.data.locale = 'en';
});

describe('SourceFooter', () => {
	it('prints source, date and cadence on one line', () => {
		expect(text(footer())).toBe('SEC filings (13F) · Quarter to 30 Sep 2026 · Quarterly');
	});

	it('ends at the date when it does not know the cadence', () => {
		expect(text(footer({ cadence: 'weekly' }))).toBe('SEC filings (13F) · As of 30 Sep 2026');
	});

	it('follows the reader’s language', () => {
		state.page.data.locale = 'pt-PT';
		expect(text(footer())).toContain('Trimestre até 30');
		expect(text(footer())).toContain('· Trimestral');
	});

	it('links the source to an https page without sending a referrer', () => {
		const out = footer({ sourceUrl: 'https://www.sec.gov/' });
		expect(out).toMatch(/<a [^>]*href="https:\/\/www\.sec\.gov\/"[^>]*>SEC filings \(13F\)<\/a>/);
		expect(out).toMatch(/<a [^>]*rel="noreferrer"/);
	});

	it.each(['http://www.sec.gov/', 'javascript:alert(1)', '/markets'])(
		'keeps the source as text for %s',
		(sourceUrl) => {
			const out = footer({ sourceUrl });
			expect(out).not.toContain('<a');
			expect(out).not.toContain(sourceUrl);
			expect(text(out)).toContain('SEC filings (13F)');
		}
	);

	it('says stale data is out of date, straight after the date', () => {
		expect(text(footer({ stale: true }))).toBe(
			'SEC filings (13F) · Quarter to 30 Sep 2026 · Out of date · Quarterly'
		);
	});

	it('says it in Portuguese too', () => {
		state.page.data.locale = 'pt-PT';
		expect(text(footer({ stale: true }))).toBe(
			'SEC filings (13F) · Trimestre até 30 set. 2026 · Desatualizado · Trimestral'
		);
	});

	it('gives the warning colour to the date and the words only', () => {
		const out = footer({ stale: true });
		expect(out.match(/is-stale/g)).toHaveLength(2);
		expect(out).toMatch(/<span class="[^"]*is-stale[^"]*">Quarter to 30 Sep 2026<\/span>/);
		expect(out).toMatch(/<span class="[^"]*is-stale[^"]*">Out of date<\/span>/);
	});

	it('adds nothing to fresh data', () => {
		expect(footer()).not.toContain('is-stale');
		expect(footer()).not.toContain('Out of date');
	});

	it.each(['', 'soon'])('leaves out the date and its separator for asOf "%s"', (asOf) => {
		expect(text(footer({ asOf }))).toBe('SEC filings (13F) · Quarterly');
		expect(text(footer({ asOf, cadence: 'weekly' }))).toBe('SEC filings (13F)');
		expect(text(footer({ asOf, stale: true }))).toBe('SEC filings (13F) · Out of date · Quarterly');
	});

	it('prints the notice after the line', () => {
		const out = text(footer({ notice: 'Positions under $10,000 are left out.' }));
		expect(out).toMatch(/Quarterly ?Positions under \$10,000 are left out\.$/);
	});
});
