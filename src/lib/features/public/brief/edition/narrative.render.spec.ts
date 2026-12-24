import { describe, expect, it, vi } from 'vitest';

// config() reads every key; a Proxy answers undefined (the default) for all but the base URL.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ PUBLIC_BASE_URL: 'https://www.norviq.org' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

import { render } from 'svelte/server';
import type { MarketBriefVM } from '#lib/features/dashboard/market-brief/types.js';
import BriefPage from '../BriefPage.svelte';
import { pageVM } from '../brief.server.js';
import type { EditionDTO, NarrativeDTO } from './types.js';

// The owner rule, checked in the rendered page: the regime, the Norviq read,
// What to watch and "Why it matters" always sit under the AI-generated label,
// and a brief without a narrative shows none of it.

const brief: MarketBriefVM = {
	slot: 'evening',
	tradingDate: '20 Nov 2026',
	tradingDateISO: '2026-11-20',
	generatedAt: '22:33',
	generatedAtISO: '2026-11-20T22:33:52Z',
	degraded: false,
	greeting: 'Here is how markets closed today.',
	groups: [],
	notes: [],
	stories: [
		{
			kind: 'story',
			text: 'Nvidia led the selloff.',
			tickers: ['NVDA'],
			sourceHost: 'cnbc.com',
			sourceURL: 'https://cnbc.com/x'
		}
	],
	previousSlot: '',
	previousDate: '',
	previousURL: '',
	latestURL: '',
	shareURL: '',
	shareNativeURL: '',
	shareTitle: '',
	shareProps: ''
};

const edition: EditionDTO = {
	schemaVersion: 2,
	id: 'MI-2026-11-20-C',
	kind: 'close',
	revision: 1,
	status: 'published',
	publishedAt: '2026-11-20T22:33:52Z',
	timezone: 'Europe/Lisbon',
	instruments: [],
	series: [],
	quality: { degraded: false, model: 'claude', missing: [] },
	catalysts: [
		{ key: 'ecb', date: '2026-11-23', time: '14:15', timezone: 'Europe/Berlin', source: 'calendar' }
	]
};

const narrative: NarrativeDTO = {
	regime: 'Risk-off: growth fears lead rates and equities.',
	read: 'Chipmakers led the selloff while Treasuries rallied.',
	watch: ['US CPI on Tuesday', 'US CPI on Tuesday'],
	items: [
		{
			kind: 'story',
			category: 'equities',
			headline: 'Nvidia drags the Nasdaq lower',
			summary: 'Chipmakers fell after soft guidance.',
			whyItMatters: 'AI spending carried the index this year.',
			tickers: ['NVDA'],
			sourceUrl: 'https://www.reuters.com/a'
		},
		{
			kind: 'story',
			category: 'rates_macro',
			headline: 'Treasury yields ease',
			summary: 'The 10-year fell 14 bp.',
			whyItMatters: 'Lower yields ease pressure on growth stocks.',
			tickers: [],
			sourceUrl: 'https://www.ft.com/b'
		}
	]
};

/** The page's HTML without Svelte's hydration comments. */
function html(lang: 'en' | 'pt-PT', n: NarrativeDTO | null, e: EditionDTO | null = edition) {
	const { body } = render(BriefPage, { props: { vm: pageVM(lang, brief, false, e, n) } });
	return body.replace(/<!--[^]*?-->/g, '');
}

/** The section labelled by `id`, start tag to its close. */
function section(page: string, id: string): string {
	const m = new RegExp(`<section[^>]*aria-labelledby="${id}"[^]*?</section>`).exec(page);
	expect(m, id).not.toBeNull();
	return m![0];
}

const LABELS = {
	en: { label: 'Analysis · AI-generated', read: 'Norviq read', why: 'Why it matters' },
	'pt-PT': { label: 'Análise · gerada por IA', read: 'Leitura Norviq', why: 'Porque importa' }
} as const;

describe('the narrative sections carry the AI-generated label', () => {
	for (const lang of ['en', 'pt-PT'] as const) {
		const L = LABELS[lang];
		const page = html(lang, narrative);

		it(`labels the regime line (${lang})`, () => {
			expect(page).toContain(
				`<p class="mi-regime">${narrative.regime}</p> <p class="mi-label">${L.label}</p>`
			);
		});

		it(`labels the Norviq read (${lang})`, () => {
			const read = section(page, 'mi-read-title');
			expect(read).toContain(`${L.read} <span class="mi-section-note">${L.label}</span>`);
			expect(read).toContain(`<p>${narrative.read}</p>`);
		});

		it(`labels What to watch, before its list (${lang})`, () => {
			const watch = section(page, 'mi-watch-title');
			expect(watch).toMatch(
				new RegExp(`<p class="mi-label">${L.label}</p>\\s*<ul class="mi-watch">`)
			);
			expect(watch.match(/<li>US CPI on Tuesday<\/li>/g)).toHaveLength(2);
		});

		it(`labels the stories that carry why it matters (${lang})`, () => {
			for (const id of ['mi-lead-title', 'mi-dev-title']) {
				const s = section(page, id);
				expect(s).toContain(`<span class="mi-section-note">${L.label}</span>`);
				expect(s).toContain(`<p class="mi-why"><strong>${L.why}:</strong>`);
			}
		});
	}

	it('opens narrative story sources in a new tab, without referrer or follow', () => {
		const page = html('en', narrative);
		const links = [
			...(section(page, 'mi-lead-title') + section(page, 'mi-dev-title')).matchAll(/<a [^>]*>/g)
		].map((m) => m[0]);
		expect(links).toHaveLength(2);
		for (const a of links) {
			expect(a).toMatch(/href="https:\/\//);
			expect(a).toContain('rel="nofollow noopener noreferrer"');
			expect(a).toContain('target="_blank"');
		}
	});
});

describe('a brief without a narrative', () => {
	for (const [name, e] of [
		['with an edition', edition],
		['without an edition', null]
	] as const) {
		it(`renders no analysis block or label (${name})`, () => {
			for (const lang of ['en', 'pt-PT'] as const) {
				const page = html(lang, null, e);
				expect(page).not.toContain('mi-regime');
				expect(page).not.toContain('mi-read');
				expect(page).not.toContain('mi-why');
				expect(page).not.toContain('mi-watch');
				expect(page).not.toContain(LABELS[lang].read);
				expect(page).not.toContain(LABELS[lang].label);
				expect(page).toContain('<p>Nvidia led the selloff.</p>');
			}
		});
	}
});

describe('the methodology', () => {
	const rich: EditionDTO = {
		...edition,
		sources: [
			{
				url: 'https://www.reuters.com/a',
				publisher: 'Reuters',
				title: 'Chipmakers slide',
				publishedAt: '2026-11-20T18:00:00Z',
				via: 'search'
			},
			{ url: 'https://www.ft.com/b', publisher: 'Financial Times', via: 'model' }
		],
		provenance: {
			attempts: [{ stage: 'write', model: 'claude-haiku-5-5', outcome: 'ok', durationMs: 41200 }],
			droppedItems: { en: 2 },
			durationMs: 41200
		}
	};

	it('renders full sources, the analysis note and the provenance block', () => {
		const m = section(html('en', narrative, rich), 'mi-method-title');
		expect(m).toContain('>Reuters</a>');
		expect(m).toContain('— Chipmakers slide');
		expect(m).toContain('· 20 November 2026');
		expect(m).toContain('(not matched to a search result)');
		expect(m).toContain('Passages labelled “Analysis · AI-generated” are the model');
		expect(m).toContain('How this edition was produced');
		expect(m).toContain('<li>Writing · claude-haiku-5-5 · ok · 41.2 s</li>');
		expect(m).toContain('<li>Sentences removed by the number check: 2</li>');
		const links = [...m.matchAll(/<a [^>]*>/g)].map((x) => x[0]);
		expect(links).toHaveLength(2);
		for (const a of links) {
			expect(a).toMatch(/href="https:\/\//);
			expect(a).toContain('rel="nofollow noopener noreferrer"');
			expect(a).toContain('target="_blank"');
		}
	});

	it('renders the legacy methodology without the new blocks', () => {
		for (const lang of ['en', 'pt-PT'] as const) {
			const m = section(html(lang, null), 'mi-method-title');
			expect(m).not.toContain('How this edition was produced');
			expect(m).not.toContain('Como esta edição foi produzida');
			expect(m).not.toContain('mi-analysis-note');
			expect(m).not.toContain('Passages labelled');
			expect(m).toContain('>cnbc.com</a>');
		}
	});
});

describe('the catalysts heading', () => {
	it('names the one date and the zone the times are in', () => {
		const en = section(html('en', null), 'mi-catalysts-title');
		expect(en).toContain('Catalysts <span class="mi-section-note">Mon 23 Nov (Lisbon time)</span>');
		const pt = section(html('pt-PT', null), 'mi-catalysts-title');
		expect(pt).toContain(
			'Agenda <span class="mi-section-note">seg., 23 nov. (hora de Lisboa)</span>'
		);
	});

	it('names only the zone when the rows carry their own dates', () => {
		const spread: EditionDTO = {
			...edition,
			catalysts: [
				...(edition.catalysts ?? []),
				{
					key: 'us_cpi',
					date: '2026-11-24',
					time: '08:30',
					timezone: 'America/New_York',
					source: 'calendar'
				}
			]
		};
		const en = section(html('en', null, spread), 'mi-catalysts-title');
		expect(en).toContain('Catalysts <span class="mi-section-note">(Lisbon time)</span>');
		expect(en).toContain('Tue 24 Nov · 13:30');
		const pt = section(html('pt-PT', null, spread), 'mi-catalysts-title');
		expect(pt).toContain('Agenda <span class="mi-section-note">(hora de Lisboa)</span>');
	});
});

describe('the session notes', () => {
	it('renders two identical notes, keyed by position', () => {
		const twice: EditionDTO = {
			...edition,
			marketSessions: [
				{ market: 'nyse', status: 'closed', name: 'Thanksgiving Day' },
				{ market: 'nyse', status: 'closed', name: 'Thanksgiving Day' }
			]
		};
		const withGroups = {
			...brief,
			groups: [
				{
					id: 'us_close',
					title: 'Wall Street closed',
					tone: 'flat',
					rows: [
						{
							symbol: '^NDX',
							flag: '',
							name: 'Nasdaq 100',
							level: '25,029',
							change: '0.00%',
							direction: 'flat'
						}
					]
				}
			]
		};
		const { body } = render(BriefPage, {
			props: { vm: pageVM('en', withGroups, false, twice, null) }
		});
		expect(body.match(/NYSE closed today: Thanksgiving Day/g)).toHaveLength(2);
	});
});

describe('the large-cap movers block', () => {
	const withMovers: EditionDTO = {
		...edition,
		movers: {
			universe: 'us_large_cap',
			asOf: '2026-11-20T21:00:00Z',
			gainers: [
				{ symbol: 'NVDA', name: 'NVIDIA', price: 182.4, changePct: 4.12, catalystItem: 0 },
				{ symbol: 'T', name: 'AT&T', price: 25, changePct: 1.5 }
			],
			losers: [{ symbol: 'INTC', name: 'Intel', price: 20.5, changePct: -6.2, catalystItem: 9 }]
		}
	};

	it('renders gainers and losers with catalysts, server-side (en)', () => {
		const page = html('en', narrative, withMovers);
		const m = section(page, 'mi-movers-title');
		expect(m).toContain(
			'Large-cap movers <span class="mi-section-note">US · as of 21:00 (Lisbon time)</span>'
		);
		expect(m).toContain('<h3 id="mi-movers-gainers" class="mi-label">Gainers</h3>');
		expect(m).toContain('<h3 id="mi-movers-losers" class="mi-label">Losers</h3>');
		expect(m).toContain('<span class="mi-mover__name">NVIDIA</span>');
		expect(m).toContain('<td>$182.40</td><td class="mi-move mi-up">+4.12%</td>');
		expect(m).toContain('<td>$20.50</td><td class="mi-move mi-down">−6.20%</td>');
		expect(m).toContain('AT&amp;T');
		// catalystItem 0 is the first narrative item, not "unconfirmed".
		expect(m).toContain('catalyst: “Nvidia drags the Nasdaq lower”');
		// Absent (AT&T) and out of range (Intel, 9).
		expect(m.match(/catalyst unconfirmed/g)).toHaveLength(2);
		// It sits in the main column, after the chart and before the stories.
		expect(page.indexOf('mi-movers-title')).toBeLessThan(page.indexOf('mi-lead-title'));
	});

	it('renders the Portuguese copy (pt-PT)', () => {
		const m = section(html('pt-PT', narrative, withMovers), 'mi-movers-title');
		expect(m).toContain(
			'Maiores variações (grandes empresas) <span class="mi-section-note">EUA · às 21:00 (hora de Lisboa)</span>'
		);
		expect(m).toContain('>Em alta</h3>');
		expect(m).toContain('>Em queda</h3>');
		expect(m).toContain('<td>$182,40</td><td class="mi-move mi-up">+4,12%</td>');
		expect(m).toContain('<td>$20,50</td><td class="mi-move mi-down">−6,20%</td>');
		expect(m).toContain('catalisador: “Nvidia drags the Nasdaq lower”');
		expect(m.match(/catalisador por confirmar/g)).toHaveLength(2);
	});

	it('links each confirmed catalyst to a story heading on the page', () => {
		const page = html('en', narrative, withMovers);
		const m = section(page, 'mi-movers-title');
		expect(m).toContain('href="#mi-story-0">catalyst: “Nvidia drags the Nasdaq lower”</a>');
		// The target exists: the lead story's heading carries the id.
		expect(page).toContain(
			'<h3 class="mi-story-title" id="mi-story-0">Nvidia drags the Nasdaq lower</h3>'
		);
		expect(page).toContain('<h3 class="mi-story-title" id="mi-story-1">Treasury yields ease</h3>');
		for (const [, id] of m.matchAll(/href="#([^"]+)"/g)) expect(page).toContain(`id="${id}"`);
	});

	it('links an earnings catalyst to "Earnings today"', () => {
		const withEarnings: MarketBriefVM = {
			...brief,
			notes: [
				{
					kind: 'earnings',
					text: 'PepsiCo reports before the open.',
					tickers: ['PEP'],
					sourceHost: ''
				}
			]
		};
		const n: NarrativeDTO = {
			...narrative,
			items: [
				...narrative.items,
				{
					kind: 'earnings',
					category: 'equities',
					headline: 'PepsiCo beats',
					summary: 'PepsiCo beat estimates.',
					whyItMatters: '',
					tickers: ['PEP'],
					sourceUrl: ''
				}
			]
		};
		const e: EditionDTO = {
			...withMovers,
			movers: {
				...withMovers.movers!,
				gainers: [{ symbol: 'PEP', name: 'PepsiCo', price: 150, changePct: 3, catalystItem: 2 }],
				losers: []
			}
		};
		const { body } = render(BriefPage, {
			props: { vm: pageVM('en', withEarnings, false, e, n) }
		});
		const page = body.replace(/<!--[^]*?-->/g, '');
		expect(section(page, 'mi-movers-title')).toContain(
			'href="#mi-earnings-title">catalyst: “Earnings today”</a>'
		);
		expect(page).toContain('<h3 id="mi-earnings-title" class="mi-label">Earnings today</h3>');
	});

	it('renders nothing for an edition without movers, and still names them as missing', () => {
		const missing: EditionDTO = {
			...edition,
			quality: {
				degraded: false,
				model: 'claude',
				missing: ['movers'],
				missingReasons: { movers: 'unavailable' }
			}
		};
		for (const [lang, label] of [
			['en', 'Large-cap movers (provider unavailable)'],
			['pt-PT', 'Maiores variações (grandes empresas) (fornecedor indisponível)']
		] as const) {
			const page = html(lang, narrative, missing);
			expect(page).not.toContain('mi-movers');
			expect(section(page, 'mi-method-title')).toContain(label);
		}
		expect(html('en', narrative)).not.toContain('mi-movers');
	});
});
