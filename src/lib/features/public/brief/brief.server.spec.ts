import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// config() reads every key; a Proxy answers undefined (the default) for all but the base URL.
// The wiring test sets PUBLIC_API_TOKEN on `env` for its own run.
const env = vi.hoisted((): Record<string, string | undefined> => ({
	PUBLIC_BASE_URL: 'https://www.norviq.org'
}));
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(env, {
			has: () => true,
			get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
		})
);

import type { RequestEvent } from '@sveltejs/kit';
import type { MarketBriefVM } from '#lib/features/dashboard/market-brief/types.js';
import { load } from '../../../../routes/(public)/brief/[date]/[slot]/+page.server.js';
import { findEdition, pageVM, validEdition, validMovers, validNarrative } from './brief.server.js';

const brief: MarketBriefVM = {
	slot: 'evening',
	tradingDate: '20 Nov 2026',
	tradingDateISO: '2026-11-20',
	generatedAt: '22:33',
	generatedAtISO: '2026-11-20T22:33:52Z',
	degraded: false,
	greeting: 'Here is how markets closed today.',
	groups: [
		{
			id: 'us_close',
			title: 'Wall Street closed lower',
			tone: 'down',
			rows: [
				{
					symbol: '^NDX',
					flag: '🇺🇸',
					name: 'Nasdaq 100',
					level: '25,029',
					change: '5.61%',
					direction: 'down'
				}
			]
		}
	],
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

interface LD {
	'@type': string;
	headline: string;
	isPartOf: unknown;
	identifier: string;
	url: string;
	dateModified: string;
	image: string[];
}

const ldOf = (json: string): LD => JSON.parse(json) as LD;

describe('brief page VM', () => {
	it('titles the page with its factual headline and edition, and keeps a query-free canonical', () => {
		const vm = pageVM('en', brief, false);
		expect(vm.heading).toBe('Wall Street closes lower as the Nasdaq 100 falls 5.61%');
		expect(vm.title).toBe('The Close — 20 Nov 2026');
		expect(vm.documentTitle).toBe(
			'Wall Street closes lower as the Nasdaq 100 falls 5.61% — The Close — 20 Nov 2026 | Norviq'
		);
		expect(vm.canonicalURL).toBe('https://www.norviq.org/brief/2026-11-20/evening');
		expect(vm.canonicalURL).not.toContain('utm_');
		expect(vm.edition.editionId).toBe('MI-2026-11-20-C');
	});

	it('marks the brief as an issue of the Market Intelligence periodical in JSON-LD', () => {
		const ld = ldOf(pageVM('pt-PT', brief, false).jsonLD);
		expect(ld['@type']).toBe('NewsArticle');
		expect(ld.headline).toBe('Wall Street fecha em queda, com o Nasdaq 100 a cair 5,61%');
		expect(ld.isPartOf).toEqual({
			'@type': 'Periodical',
			name: 'Norviq Market Intelligence',
			url: 'https://www.norviq.org/brief'
		});
		expect(ld.identifier).toBe('MI-2026-11-20-C');
		expect(ld.url).toBe('https://www.norviq.org/brief/2026-11-20/evening?lang=pt-PT');
	});

	it('takes dateModified from the edition', () => {
		const edition = validEdition({
			schemaVersion: 2,
			id: 'MI-2026-11-20-C',
			revision: 2,
			publishedAt: '2026-11-20T23:05:00Z',
			instruments: [],
			series: []
		});
		const vm = pageVM('en', brief, false, edition);
		expect(vm.modifiedISO).toBe('2026-11-20T23:05:00Z');
		expect(ldOf(vm.jsonLD).dateModified).toBe('2026-11-20T23:05:00Z');
		expect(vm.edition.revision).toBe(2);
	});
});

describe('brief page data', () => {
	const SERVER_ONLY = [
		'markets',
		'missingReasons',
		'categories',
		'catalystTitles',
		'weekdaysShort',
		'monthsShort',
		'sessionNoteClosed',
		'sessionNoteEarly',
		'sessionNoteEarlyNoTime',
		'earningsTitle',
		'provWebSearches',
		'provDuration',
		'provDropped',
		'provUntranslated',
		'provOmitted',
		'names'
	];
	const narrative = validNarrative({ regime: 'Risk-off.', read: 'Chips led.', items: [] });

	for (const lang of ['en', 'pt-PT'] as const) {
		it(`carries no narrative and no server-only strings (${lang})`, () => {
			const vm = pageVM(lang, brief, false, null, narrative);
			expect(Object.keys(vm)).not.toContain('narrative');
			for (const k of SERVER_ONLY) expect(Object.keys(vm.labels), k).not.toContain(k);
			expect(vm.labels.lisbonTime).toBe(lang === 'en' ? '(Lisbon time)' : '(hora de Lisboa)');
			expect(vm.edition.regime).toBe('Risk-off.');
			expect(vm.edition.read).toBe('Chips led.');
		});
	}
});

describe('brief page export URLs', () => {
	const withRevision = (revision: number) =>
		validEdition({
			schemaVersion: 2,
			id: 'MI-2026-11-20-C',
			revision,
			instruments: [],
			series: []
		});

	it('puts the revision on og:image', () => {
		const en = pageVM('en', brief, false, withRevision(2));
		expect(en.ogImageURL).toBe('https://www.norviq.org/brief/2026-11-20/evening/og.png?rev=2');
		expect(ldOf(en.jsonLD).image).toEqual([en.ogImageURL]);
		const pt = pageVM('pt-PT', brief, false, withRevision(2));
		expect(pt.ogImageURL).toBe(
			'https://www.norviq.org/brief/2026-11-20/evening/og.png?lang=pt-PT&rev=2'
		);
		expect(ldOf(pt.jsonLD).image).toEqual([pt.ogImageURL]);
	});

	it('leaves og:image unversioned for a legacy brief', () => {
		expect(pageVM('en', brief, false, null).ogImageURL).not.toContain('rev=');
		expect(pageVM('en', brief, false, withRevision(0)).ogImageURL).not.toContain('rev=');
	});

	it('builds the export URLs', () => {
		const vm = pageVM('en', brief, false);
		expect(vm.exportsURL).toBe('/brief/2026-11-20/evening/exports.json');
		expect(vm.exportFallback.pdf).toBe('/brief/2026-11-20/evening/report.pdf');
		expect(pageVM('pt-PT', brief, false).exportFallback.social).toBe(
			'/brief/2026-11-20/evening/social.png?lang=pt-PT'
		);
	});
});

describe('validEdition', () => {
	it('drops malformed instruments and series instead of failing the page', () => {
		const e = validEdition({
			schemaVersion: 2,
			id: 'MI-1',
			instruments: [
				{ symbol: '^NDX', last: 1, previousClose: 1, change: 0, changePct: 0, precision: 2 },
				{ symbol: '^GSPC', last: 'NaN', previousClose: 1, change: 0, changePct: 0, precision: 2 },
				null
			],
			series: [
				{ symbol: '^NDX', points: [[1, 2]] },
				{ symbol: '^GSPC', points: [[1, null]] }
			]
		});
		expect(e?.instruments.map((i) => i.symbol)).toEqual(['^NDX']);
		expect(e?.series.map((s) => s.symbol)).toEqual(['^NDX']);
	});

	it('accepts the backend shape and fills a missing quality block', () => {
		const e = validEdition({ schemaVersion: 2, id: 'MI-1', instruments: [], series: [] });
		expect(e?.quality).toEqual({ degraded: false, model: '', missing: [] });
	});

	it('rejects anything a renderer could not trust', () => {
		for (const raw of [
			null,
			undefined,
			'x',
			{},
			{ id: '' },
			{ id: 'MI-1', instruments: 'no', series: [] }
		]) {
			expect(validEdition(raw)).toBeNull();
		}
	});
});

const ndx = {
	symbol: '^NDX',
	name: 'Nasdaq 100',
	assetClass: 'index',
	region: 'US',
	unit: 'points',
	precision: 2,
	last: 100,
	previousClose: 101,
	change: -1,
	changePct: -0.99,
	asOf: '2026-11-20T21:00:00Z',
	source: 'yahoo'
};

const base = { schemaVersion: 2, id: 'MI-1', instruments: [ndx], series: [] };

describe('validEdition S2-S6 parts', () => {
	it('keeps the S2–S6 parts', () => {
		const raw = {
			...base,
			instruments: [
				{
					...ndx,
					dayLow: 99,
					dayHigh: 102,
					yearLow: 80,
					yearHigh: 120,
					volume: 5000,
					session: 'closed'
				}
			],
			quality: {
				degraded: false,
				model: 'm',
				missing: ['x'],
				missingReasons: { x: 'source down' }
			},
			marketSessions: [
				{ market: 'nyse', status: 'closed', name: 'Thanksgiving Day' },
				{
					market: 'sifma',
					status: 'early_close',
					name: 'Bond early close',
					closeAt: '2026-11-27T18:00:00Z'
				}
			],
			curve: { name: '2s10s', bps: 45.5, changeBps: -2, asOf: '2026-11-20T21:00:00Z' },
			sources: [
				{ url: 'https://a.com/x', publisher: 'A', via: 'web_search', pageAge: '2 days' },
				{
					url: 'https://b.com/y',
					title: 'B',
					publisher: 'B',
					via: 'headline',
					publishedAt: '2026-11-20'
				}
			],
			catalysts: [
				{ key: 'cpi', date: '2026-12-10', time: '13:30', timezone: 'UTC', source: 'bls' },
				{
					key: 'earn',
					date: '2026-12-11',
					timezone: 'America/New_York',
					symbol: 'NVDA',
					session: 'amc',
					source: 'x'
				},
				{ key: 'fomc', date: '2026-12-16', timezone: 'America/New_York', source: 'fed' }
			],
			provenance: {
				attempts: [
					{ model: 'a', outcome: 'ok', durationMs: 10, stage: 'draft' },
					{ model: 'b', outcome: 'error', error: 'boom', durationMs: 5 }
				],
				webSearches: 2,
				droppedItems: { story: 1 },
				durationMs: 15
			}
		};
		expect(validEdition(raw)).toEqual({
			...raw,
			kind: '',
			revision: 0,
			status: '',
			publishedAt: '',
			marketDataAsOf: null,
			timezone: ''
		});
	});

	it('drops bad optional entries', () => {
		const e = validEdition({
			...base,
			instruments: [
				{ ...ndx, dayLow: 'x', dayHigh: Infinity, yearLow: 80, session: 'weird' },
				{ ...ndx, symbol: '^GSPC' }
			],
			marketSessions: [
				{ market: '', status: 'closed', name: 'n' },
				{ market: 'nyse', status: 'closed', name: 'n' },
				{ market: 'sifma', status: 'closed', name: 7 },
				{ market: 'xetra', status: 5, name: 'n' },
				{ market: 'jpx', status: 'early_close', name: 'n', closeAt: 'not a date' },
				{ market: 'hkex', status: 'early_close', name: 'n', closeAt: '2026-11-27T08:00:00Z' },
				null
			],
			curve: { name: '2s10s', bps: null, changeBps: 1, asOf: 'a' },
			sources: [
				{ url: 'javascript:alert(1)', publisher: 'A', via: 'model' },
				{ url: 'https://ok.com', via: 'model' },
				{ url: 'https://ok.com', publisher: 'OK', via: 'model' }
			],
			catalysts: [
				{ key: 'a', date: '2026-12-10', timezone: 'Mars/Base', source: 's' },
				{ date: '2026-12-10', timezone: 'UTC', source: 's' },
				{ key: 'a', timezone: 'UTC', source: 's' },
				{ key: 'a', date: '2026-12-10', timezone: 'UTC', source: 's' }
			]
		});
		expect(e?.instruments[0]).toEqual({ ...ndx, yearLow: 80 });
		expect(e?.instruments[1]).toEqual({ ...ndx, symbol: '^GSPC' });
		expect(e?.marketSessions).toEqual([
			{ market: 'nyse', status: 'closed', name: 'n' },
			{ market: 'jpx', status: 'early_close', name: 'n' },
			{ market: 'hkex', status: 'early_close', name: 'n', closeAt: '2026-11-27T08:00:00Z' }
		]);
		expect(e).not.toHaveProperty('curve');
		expect(e?.sources?.map((s) => s.publisher)).toEqual(['OK']);
		expect(e?.catalysts).toHaveLength(1);
	});

	it('leaves an S1-era edition with no new keys', () => {
		const e = validEdition(base);
		expect(e).toEqual({
			schemaVersion: 2,
			id: 'MI-1',
			kind: '',
			revision: 0,
			status: '',
			publishedAt: '',
			marketDataAsOf: null,
			timezone: '',
			instruments: [ndx],
			series: [],
			quality: { degraded: false, model: '', missing: [] }
		});
		expect(Object.keys(e ?? {})).not.toContain('curve');
		expect(Object.keys(e ?? {})).not.toContain('sources');
		expect(Object.keys(e ?? {})).not.toContain('marketSessions');
	});
});

describe('validNarrative', () => {
	it('is null without an items array', () => {
		for (const raw of [null, 'x', 5, {}, { items: 'no' }]) expect(validNarrative(raw)).toBeNull();
	});

	it('cleans the items and the lists', () => {
		const n = validNarrative({
			regime: '  risk-off ',
			read: ' read ',
			watch: 'text',
			items: [
				{
					kind: 'story',
					headline: ' H ',
					summary: ' S ',
					category: 'bogus',
					sourceUrl: 'http://x.com',
					tickers: [' NVDA ']
				},
				{ kind: 'story', summary: 'no headline' },
				{ kind: 'story', headline: 'h' },
				{ headline: 'h', summary: 's' },
				{
					kind: 'k',
					headline: 'h',
					summary: 's',
					category: 'rates_macro',
					whyItMatters: ' why ',
					sourceUrl: 'https://x.com/a'
				}
			]
		});
		expect(n).toEqual({
			regime: 'risk-off',
			read: 'read',
			watch: [],
			items: [
				{
					kind: 'story',
					category: '',
					headline: 'H',
					summary: 'S',
					whyItMatters: '',
					tickers: ['NVDA'],
					sourceUrl: '',
					index: 0
				},
				{
					kind: 'k',
					category: 'rates_macro',
					headline: 'h',
					summary: 's',
					whyItMatters: 'why',
					tickers: [],
					sourceUrl: 'https://x.com/a',
					index: 4
				}
			]
		});
	});

	it('drops an item whose headline or summary is blank after trimming', () => {
		const n = validNarrative({
			items: [
				{ kind: 'story', headline: '   ', summary: 's' },
				{ kind: 'story', headline: 'h', summary: ' \n ' },
				{ kind: 'story', headline: 'h', summary: 's' }
			]
		});
		expect(n?.items.map((i) => [i.headline, i.summary])).toEqual([['h', 's']]);
	});

	it('keeps a narrative with every field empty', () => {
		expect(validNarrative({ items: [] })).toEqual({ regime: '', read: '', watch: [], items: [] });
	});
});

describe('validEdition movers', () => {
	const shape = { schemaVersion: 2, id: 'MI-2026-12-03-C', instruments: [], series: [] };
	const movers = {
		universe: 'us_large_cap',
		asOf: '2026-12-03T21:00:00Z',
		gainers: [
			{ symbol: 'NVDA', name: 'NVIDIA', price: 182.4, changePct: 4.12, catalystItem: 2 },
			{ symbol: 'AVGO', name: 'Broadcom', price: 410.1, changePct: 3.05, catalystItem: 0 }
		],
		losers: [{ symbol: 'INTC', name: 'Intel', price: 20.5, changePct: -6.2 }]
	};

	it('keeps a well-formed block as it came', () => {
		expect(validEdition({ ...shape, movers })?.movers).toEqual(movers);
	});

	it('leaves movers out of an edition without the block', () => {
		const e = validEdition({
			...shape,
			quality: { degraded: false, model: 'm', missing: ['movers'] }
		});
		expect(e).not.toBeNull();
		expect(e).not.toHaveProperty('movers');
		expect(e?.quality.missing).toEqual(['movers']);
	});

	it('keeps catalystItem 0, which is an index and not "none"', () => {
		const m = validMovers(movers);
		expect(m?.gainers[1].catalystItem).toBe(0);
		expect(m?.gainers[1]).toHaveProperty('catalystItem', 0);
	});

	it('leaves catalystItem absent when the backend sent none', () => {
		expect(validMovers(movers)?.losers[0]).not.toHaveProperty('catalystItem');
	});

	it('drops a catalystItem that is no index, and keeps its row', () => {
		for (const bad of [-1, 1.5, '2', null, Number.NaN, true]) {
			const m = validMovers({
				...movers,
				losers: [{ symbol: 'INTC', name: 'Intel', price: 20.5, changePct: -6.2, catalystItem: bad }]
			});
			expect(m?.losers, String(bad)).toEqual([
				{ symbol: 'INTC', name: 'Intel', price: 20.5, changePct: -6.2 }
			]);
		}
	});

	it('keeps an out-of-range catalystItem: only the page knows the narrative', () => {
		const m = validMovers({
			...movers,
			losers: [{ symbol: 'INTC', name: 'Intel', price: 20.5, changePct: -6.2, catalystItem: 99 }]
		});
		expect(m?.losers[0].catalystItem).toBe(99);
	});

	it('drops a row without its required fields, alone', () => {
		const m = validMovers({
			...movers,
			gainers: [
				...movers.gainers,
				null,
				'NVDA',
				{ name: 'No symbol', price: 1, changePct: 1 },
				{ symbol: 'X', price: 1, changePct: 1 },
				{ symbol: 'X', name: 'No price', changePct: 1 },
				{ symbol: 'X', name: 'Text price', price: '1', changePct: 1 },
				{ symbol: 'X', name: 'Infinite move', price: 1, changePct: Number.POSITIVE_INFINITY }
			]
		});
		expect(m?.gainers).toEqual(movers.gainers);
	});

	it('drops a malformed block and keeps the edition', () => {
		for (const bad of [
			null,
			'movers',
			[],
			{ ...movers, universe: 'eu_large_cap' },
			{ ...movers, universe: undefined },
			{ ...movers, asOf: 'yesterday' },
			{ ...movers, asOf: undefined },
			{ ...movers, gainers: 'NVDA' },
			{ ...movers, losers: undefined },
			{ ...movers, gainers: [null], losers: [{ symbol: 'INTC' }] }
		]) {
			const e = validEdition({ ...shape, movers: bad });
			expect(e?.id, JSON.stringify(bad)).toBe('MI-2026-12-03-C');
			expect(e, JSON.stringify(bad)).not.toHaveProperty('movers');
		}
	});
});

/** A request for the brief of 2026-11-19 evening, in `lang`. */
function briefEvent(lang: string): RequestEvent {
	const url = new URL(
		'https://www.norviq.org/brief/2026-11-19/evening' + (lang === 'en' ? '' : '?lang=' + lang)
	);
	return {
		url,
		params: { date: '2026-11-19', slot: 'evening' },
		request: new Request(url),
		getClientAddress: () => '',
		locals: { locale: lang, session: { accessToken: '' } },
		setHeaders: () => {}
	} as unknown as RequestEvent;
}

describe('the narrative from the backend to the page', () => {
	const body = {
		enabled: true,
		slot: 'evening',
		tradingDate: '2026-11-19',
		generatedAt: '2026-11-19T22:33:52Z',
		degraded: false,
		greeting: 'Here is how markets closed today.',
		groups: [
			{
				id: 'us_close',
				title: 'Wall Street closed lower',
				tone: 'down',
				rows: [
					{
						symbol: '^NDX',
						flag: '',
						name: 'Nasdaq 100',
						level: '25,029',
						changePercent: '5.61%',
						direction: 'down'
					}
				]
			}
		],
		items: [{ kind: 'story', text: 'Nvidia led the selloff.', tickers: [], sourceUrl: '' }],
		edition: {
			schemaVersion: 2,
			id: 'MI-2026-11-19-C',
			revision: 1,
			publishedAt: '2026-11-19T22:33:52Z',
			instruments: [],
			series: []
		},
		narrative: {
			regime: '  Risk-off: growth fears lead rates and equities.  ',
			read: 'Chipmakers led the selloff.',
			watch: ['US CPI on Tuesday', '  '],
			items: [
				{
					kind: 'story',
					category: 'equities',
					headline: 'Nvidia drags the Nasdaq lower',
					summary: 'Chipmakers fell after soft guidance.',
					whyItMatters: 'AI spending carried the index this year.',
					tickers: ['NVDA'],
					sourceUrl: 'http://insecure.example/a'
				}
			]
		}
	};
	const fetchStub = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body)));

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-11-20T09:00:00Z'));
		env.PUBLIC_API_TOKEN = 'test-token';
		vi.stubGlobal('fetch', fetchStub);
	});

	afterEach(() => {
		vi.useRealTimers();
		delete env.PUBLIC_API_TOKEN;
		vi.unstubAllGlobals();
	});

	it('validates the narrative the backend sends with the edition', async () => {
		const found = await findEdition(briefEvent('en'), {
			lang: 'en',
			slot: 'evening',
			date: '2026-11-19'
		});
		const req = fetchStub.mock.calls[0][0];
		expect(req instanceof URL && req.searchParams.get('include')).toBe('edition');
		expect(found.edition?.id).toBe('MI-2026-11-19-C');
		expect(found.narrative).toEqual(validNarrative(body.narrative));
		expect(found.narrative?.regime).toBe('Risk-off: growth fears lead rates and equities.');
		expect(found.narrative?.watch).toEqual(['US CPI on Tuesday']);
		expect(found.narrative?.items[0].sourceUrl).toBe('');
	});

	it('renders it into the page through the edition view model', async () => {
		const out = (await load(briefEvent('pt-PT') as Parameters<typeof load>[0])) as {
			vm: ReturnType<typeof pageVM>;
		};
		expect(Object.keys(out.vm)).not.toContain('narrative');
		expect(out.vm.edition.regime).toBe('Risk-off: growth fears lead rates and equities.');
		expect(out.vm.edition.read).toBe('Chipmakers led the selloff.');
		expect(out.vm.edition.lead?.headline).toBe('Nvidia drags the Nasdaq lower');
	});
});

describe('a brief the backend cannot send right now', () => {
	const START = new Date('2026-12-01T09:00:00Z').getTime();
	const MINUTE = 60_000;
	const latest = (date: string) => ({
		enabled: true,
		slot: 'morning',
		tradingDate: date,
		generatedAt: date + 'T06:30:00Z',
		degraded: false,
		greeting: 'Good morning.',
		groups: [
			{
				id: 'us_futures',
				title: 'Futures are flat',
				tone: 'flat',
				rows: [
					{
						symbol: '^NDX',
						flag: '',
						name: 'Nasdaq 100',
						level: '25,029',
						changePercent: '0.01%',
						direction: 'up'
					}
				]
			}
		],
		items: []
	});
	let answer: () => Promise<Response>;
	const fetchStub = vi.fn<typeof fetch>(() => answer());
	const ok = (date: string) => () => Promise.resolve(Response.json(latest(date)));
	const status = (code: number) => () => Promise.resolve(new Response('{}', { status: code }));

	// The cache belongs to the module: a fresh one is a fresh Worker instance.
	let find: () => Promise<string>;

	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(START);
		env.PUBLIC_API_TOKEN = 'test-token';
		fetchStub.mockClear();
		vi.stubGlobal('fetch', fetchStub);
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.resetModules();
		const fresh = await import('./brief.server.js');
		find = async () =>
			(await fresh.findBrief(briefEvent('en'), { lang: 'en', slot: '', date: '' })).tradingDateISO;
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		delete env.PUBLIC_API_TOKEN;
		vi.unstubAllGlobals();
	});

	it.each([
		['a refusal', status(429)],
		['a server error', status(503)],
		['no answer', () => Promise.reject(new TypeError('fetch failed'))]
	])('keeps the last good one after %s, and asks again a minute later', async (_name, failure) => {
		answer = ok('2026-11-30');
		expect(await find()).toBe('2026-11-30');

		vi.setSystemTime(START + 6 * MINUTE);
		answer = failure;
		expect(await find()).toBe('2026-11-30');
		const asked = fetchStub.mock.calls.length;
		expect(await find()).toBe('2026-11-30');
		expect(fetchStub.mock.calls.length).toBe(asked);

		vi.setSystemTime(START + 8 * MINUTE);
		answer = ok('2026-12-01');
		expect(await find()).toBe('2026-12-01');
	});

	it("does not answer the next visitor with one visitor's refusal", async () => {
		answer = status(429);
		await expect(find()).rejects.toThrow('unavailable');
		answer = ok('2026-11-30');
		expect(await find()).toBe('2026-11-30');
	});

	it('waits a minute after a server error when there is nothing to show', async () => {
		answer = status(503);
		await expect(find()).rejects.toThrow('unavailable');
		answer = ok('2026-11-30');
		await expect(find()).rejects.toThrow('unavailable');
		vi.setSystemTime(START + 2 * MINUTE);
		expect(await find()).toBe('2026-11-30');
	});
});
