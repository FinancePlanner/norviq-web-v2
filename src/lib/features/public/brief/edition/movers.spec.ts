import { describe, expect, it } from 'vitest';
import type { MarketBriefVM } from '#lib/features/dashboard/market-brief/types.js';
import { editionPageVM } from './map.js';
import { catalystHeadline, esc, moversHTML, moversVM } from './movers.js';
import { editionStrings } from './strings.js';
import type { EditionDTO, EditionMoversDTO, NarrativeDTO, NarrativeItemDTO } from './types.js';

const en = editionStrings('en');
const pt = editionStrings('pt-PT');

const brief: MarketBriefVM = {
	slot: 'evening',
	tradingDate: '3 Dec 2026',
	tradingDateISO: '2026-12-03',
	generatedAt: '22:33',
	generatedAtISO: '2026-12-03T22:33:52Z',
	degraded: false,
	greeting: '',
	groups: [],
	notes: [],
	stories: [],
	previousSlot: '',
	previousDate: '',
	previousURL: '',
	latestURL: '',
	shareURL: '',
	shareNativeURL: '',
	shareTitle: '',
	shareProps: ''
};

function edition(movers?: EditionMoversDTO): EditionDTO {
	return {
		schemaVersion: 2,
		id: 'MI-2026-12-03-C',
		kind: 'close',
		revision: 1,
		status: 'published',
		publishedAt: '2026-12-03T22:33:52Z',
		timezone: 'Europe/Lisbon',
		instruments: [],
		series: [],
		quality: { degraded: false, model: 'claude', missing: [] },
		...(movers ? { movers } : {})
	};
}

const item = (headline: string, kind = 'story', index?: number): NarrativeItemDTO => ({
	kind,
	category: 'equities',
	headline,
	summary: headline + '.',
	whyItMatters: '',
	tickers: [],
	sourceUrl: '',
	...(index === undefined ? {} : { index })
});

const narrative = (items: NarrativeItemDTO[]): NarrativeDTO => ({
	regime: '',
	read: '',
	watch: [],
	items
});

/** Items 0, 1 and 2, as validNarrative leaves them when none was dropped. */
const THREE = narrative([
	item('Nvidia leads chipmakers higher', 'story', 0),
	item('PepsiCo beats', 'earnings', 1),
	item('Intel slides on guidance', 'story', 2)
]);

const MOVERS: EditionMoversDTO = {
	universe: 'us_large_cap',
	// 21:00 UTC is 21:00 in Lisbon in December.
	asOf: '2026-12-03T21:00:00Z',
	gainers: [
		{ symbol: 'NVDA', name: 'NVIDIA', price: 1182.4, changePct: 4.12, catalystItem: 0 },
		{ symbol: 'T', name: 'AT&T <Inc>', price: 25, changePct: 1.5 }
	],
	losers: [{ symbol: 'INTC', name: 'Intel', price: 20.5, changePct: -6.2, catalystItem: 2 }]
};

describe('catalystHeadline', () => {
	it('resolves index 0 to the first item, never to unconfirmed', () => {
		expect(catalystHeadline(0, THREE)).toBe('Nvidia leads chipmakers higher');
	});

	it('is unconfirmed without an index', () => {
		expect(catalystHeadline(undefined, THREE)).toBe('');
	});

	it('is unconfirmed out of range, or for an index that is no index', () => {
		expect(catalystHeadline(3, THREE)).toBe('');
		expect(catalystHeadline(99, THREE)).toBe('');
		expect(catalystHeadline(-1, THREE)).toBe('');
		expect(catalystHeadline(1.5, THREE)).toBe('');
	});

	it('is unconfirmed without a narrative', () => {
		expect(catalystHeadline(0, null)).toBe('');
	});

	it("counts the backend's items, dropped ones too", () => {
		// The backend sent four items; the page dropped item 1 as invalid.
		const n = narrative([
			item('Zero', 'story', 0),
			item('Two', 'story', 2),
			item('Three', 'story', 3)
		]);
		expect(catalystHeadline(2, n)).toBe('Two');
		expect(catalystHeadline(3, n)).toBe('Three');
		expect(catalystHeadline(1, n)).toBe('');
	});

	it('points at an earnings item as well as a story', () => {
		expect(catalystHeadline(1, THREE)).toBe('PepsiCo beats');
	});

	it('uses the array position for items without a recorded index', () => {
		const n = narrative([item('First'), item('Second')]);
		expect(catalystHeadline(0, n)).toBe('First');
		expect(catalystHeadline(1, n)).toBe('Second');
	});
});

describe('moversVM', () => {
	it('formats prices and moves in each language', () => {
		const vmEn = moversVM(MOVERS, THREE, 'en', en)!;
		expect(vmEn.title).toBe('Large-cap movers');
		expect(vmEn.note).toBe('US · as of 21:00 (Lisbon time)');
		expect(vmEn.lists.map((l) => l.title)).toEqual(['Gainers', 'Losers']);
		expect(vmEn.lists[0].rows[0]).toEqual({
			symbol: 'NVDA',
			name: 'NVIDIA',
			price: '$1,182.40',
			change: '+4.12%',
			direction: 'up',
			catalyst: 'Nvidia leads chipmakers higher'
		});
		expect(vmEn.lists[1].rows[0]).toMatchObject({
			price: '$20.50',
			change: '−6.20%',
			direction: 'down',
			catalyst: 'Intel slides on guidance'
		});

		const vmPt = moversVM(MOVERS, THREE, 'pt-PT', pt)!;
		expect(vmPt.title).toBe('Maiores variações (grandes empresas)');
		expect(vmPt.note).toBe('EUA · às 21:00 (hora de Lisboa)');
		expect(vmPt.lists.map((l) => l.title)).toEqual(['Em alta', 'Em queda']);
		expect(vmPt.lists[0].rows[0]).toMatchObject({ price: '$1.182,40', change: '+4,12%' });
		expect(vmPt.lists[1].rows[0]).toMatchObject({ price: '$20,50', change: '−6,20%' });
	});

	it('leaves a row without a catalyst unconfirmed', () => {
		expect(moversVM(MOVERS, THREE, 'en', en)!.lists[0].rows[1].catalyst).toBe('');
	});

	it('is null without a block, and omits an empty list', () => {
		expect(moversVM(undefined, THREE, 'en', en)).toBeNull();
		expect(moversVM({ ...MOVERS, gainers: [], losers: [] }, THREE, 'en', en)).toBeNull();
		const losersOnly = moversVM({ ...MOVERS, gainers: [] }, THREE, 'en', en)!;
		expect(losersOnly.lists.map((l) => l.id)).toEqual(['losers']);
	});
});

describe('moversHTML', () => {
	it('is empty without a block', () => {
		expect(moversHTML(null)).toBe('');
	});

	it('escapes every backend string', () => {
		expect(esc(`<a href="x">'&'</a>`)).toBe(
			'&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'
		);
		const n = narrative([item('Chips <b>rally</b> & "more"', 'story', 0)]);
		const html = moversHTML(
			moversVM(
				{
					...MOVERS,
					gainers: [
						{ symbol: '<NVDA>', name: 'AT&T <Inc>', price: 1, changePct: 1, catalystItem: 0 }
					]
				},
				n,
				'en',
				en
			)
		);
		expect(html).toContain('AT&amp;T &lt;Inc&gt;');
		expect(html).toContain('&lt;NVDA&gt;');
		expect(html).toContain('catalyst: “Chips &lt;b&gt;rally&lt;/b&gt; &amp; &quot;more&quot;”');
		expect(html).not.toContain('<Inc>');
		expect(html).not.toContain('<b>');
	});

	it('is one section with no section inside it', () => {
		const html = moversHTML(moversVM(MOVERS, THREE, 'en', en));
		expect(html.match(/<section/g)).toHaveLength(1);
		expect(html.startsWith('<section class="mi-movers" aria-labelledby="mi-movers-title">')).toBe(
			true
		);
		expect(html.endsWith('</section>')).toBe(true);
	});
});

describe('editionPageVM movers', () => {
	it('renders the block from the edition and the narrative', () => {
		const vm = editionPageVM(brief, edition(MOVERS), 'en', en, THREE);
		expect(vm.moversHTML).toContain('Large-cap movers');
		expect(vm.moversHTML).toContain('catalyst: “Nvidia leads chipmakers higher”');
		expect(vm.moversHTML).toContain('catalyst: “Intel slides on guidance”');
		expect(vm.moversHTML).toContain('catalyst unconfirmed');
	});

	it('marks every catalyst unconfirmed without a narrative', () => {
		const vm = editionPageVM(brief, edition(MOVERS), 'pt-PT', pt, null);
		expect(vm.moversHTML.match(/catalisador por confirmar/g)).toHaveLength(3);
		expect(vm.moversHTML).not.toContain('catalisador: ');
	});

	it('is empty for an edition without movers, and for a legacy brief', () => {
		expect(editionPageVM(brief, edition(), 'en', en, THREE).moversHTML).toBe('');
		expect(editionPageVM(brief, null, 'en', en, THREE).moversHTML).toBe('');
	});

	it('still names a bare movers missing key', () => {
		const e = edition();
		e.quality.missing = ['movers'];
		e.quality.missingReasons = { movers: 'holiday' };
		const vm = editionPageVM(brief, e, 'en', en, THREE);
		expect(vm.moversHTML).toBe('');
		expect(vm.missing).toEqual(['Large-cap movers (market holiday)']);
	});
});
