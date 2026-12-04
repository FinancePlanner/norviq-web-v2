import { describe, expect, it } from 'vitest';
import type { MarketBriefVM } from '#lib/features/dashboard/market-brief/types.js';
import { editionId, editionPageVM, headlineFor } from './map.js';
import { editionStrings } from './strings.js';
import type { CatalystDTO, EditionDTO, NarrativeDTO } from './types.js';

const MINUS = '−';
const t = editionStrings('en');

function brief(overrides: Partial<MarketBriefVM> = {}): MarketBriefVM {
	return {
		slot: 'evening',
		tradingDate: '20 Nov 2026',
		tradingDateISO: '2026-11-20',
		generatedAt: '22:33',
		generatedAtISO: '2026-11-20T22:33:52Z',
		degraded: false,
		greeting: 'Here is how markets closed today.',
		groups: [
			{
				id: 'eu_close',
				title: 'Europe closed lower',
				tone: 'down',
				rows: [
					{
						symbol: '^GDAXI',
						flag: '🇩🇪',
						name: 'DAX',
						level: '24,803',
						change: '2.60%',
						direction: 'down'
					}
				]
			},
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
					},
					{
						symbol: '^GSPC',
						flag: '🇺🇸',
						name: 'S&P 500',
						level: '6,910',
						change: '3.70%',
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
				sourceURL: 'https://www.cnbc.com/a'
			},
			{ kind: 'story', text: 'Yields eased.', tickers: [], sourceHost: '', sourceURL: '' },
			{
				kind: 'story',
				text: 'Oil rose.',
				tickers: [],
				sourceHost: 'cnbc.com',
				sourceURL: 'https://www.cnbc.com/b'
			}
		],
		previousSlot: 'morning',
		previousDate: '2026-11-20',
		previousURL: '',
		latestURL: '',
		shareURL: '',
		shareNativeURL: '',
		shareTitle: '',
		shareProps: '',
		...overrides
	};
}

const t0 = Date.UTC(2026, 10, 20, 14, 30) / 1000;

function edition(): EditionDTO {
	return {
		schemaVersion: 2,
		id: 'MI-2026-11-20-C',
		kind: 'close',
		revision: 1,
		status: 'published',
		publishedAt: '2026-11-20T22:33:52Z',
		marketDataAsOf: '2026-11-20T21:10:00Z',
		timezone: 'Europe/Lisbon',
		instruments: [
			{
				symbol: '^GDAXI',
				name: 'DAX',
				assetClass: 'index',
				region: 'DE',
				group: 'eu_close',
				unit: 'points',
				currency: 'EUR',
				precision: 2,
				last: 24803.2,
				previousClose: 25464.47,
				change: -661.27,
				changePct: -2.6,
				asOf: '2026-11-20T16:35:00Z',
				source: 'yahoo'
			},
			{
				symbol: '^NDX',
				name: 'Nasdaq 100',
				assetClass: 'index',
				region: 'US',
				group: 'us_close',
				unit: 'points',
				currency: 'USD',
				precision: 2,
				last: 25029.33,
				previousClose: 26519.65,
				change: -1490.32,
				changePct: -5.62,
				asOf: '2026-11-20T21:10:00Z',
				source: 'yahoo'
			},
			{
				symbol: '^GSPC',
				name: 'S&P 500',
				assetClass: 'index',
				region: 'US',
				group: 'us_close',
				unit: 'points',
				currency: 'USD',
				precision: 2,
				last: 6910.12,
				previousClose: 7175.51,
				change: -265.39,
				changePct: -3.7,
				asOf: '2026-11-20T21:10:00Z',
				source: 'yahoo'
			},
			{
				symbol: 'BZ=F',
				name: 'Brent crude',
				assetClass: 'commodity',
				region: '',
				unit: 'usd_bbl',
				currency: 'USD',
				precision: 2,
				last: 89.87,
				previousClose: 89.44,
				change: 0.43,
				changePct: 0.48,
				asOf: '2026-11-20T21:59:00Z',
				source: 'yahoo'
			},
			{
				symbol: '^TNX',
				name: 'US 10-year Treasury yield',
				assetClass: 'rate',
				region: 'US',
				unit: 'percent',
				precision: 3,
				last: 4.91,
				previousClose: 5.049,
				change: -0.139,
				changePct: -2.75,
				changeBps: -13.9,
				asOf: '2026-11-20T20:59:00Z',
				source: 'yahoo'
			}
		],
		series: [
			{
				symbol: '^NDX',
				interval: '5m',
				timezone: 'America/New_York',
				points: [
					[t0, 26500],
					[t0 + 3 * 3600, 25800],
					[t0 + 6.5 * 3600, 25029.33]
				],
				asOf: '2026-11-20T21:00:00Z',
				source: 'yahoo'
			},
			{
				symbol: '^GSPC',
				interval: '5m',
				timezone: 'America/New_York',
				points: [
					[t0, 7170],
					[t0 + 6.5 * 3600, 6910.12]
				],
				asOf: '2026-11-20T21:00:00Z',
				source: 'yahoo'
			}
		],
		quality: { degraded: false, model: 'claude', missing: ['series:^DJI', 'quote:^HSI'] }
	};
}

describe('editionPageVM with an edition', () => {
	const vm = editionPageVM(brief(), edition(), 'en', t);

	it('names the edition', () => {
		expect(vm.kind).toBe('close');
		expect(vm.editionName).toBe('The Close');
		expect(vm.editionId).toBe('MI-2026-11-20-C');
		expect(vm.revision).toBe(1);
		expect(vm.dateLong).toBe('20 November 2026');
		expect(vm.publishedTime).toBe('22:33');
		expect(vm.dataAsOfTime).toBe('21:10');
	});

	it('writes a factual headline from the lead session and its largest mover', () => {
		expect(vm.headline).toBe('Wall Street closes lower as the Nasdaq 100 falls 5.62%');
	});

	it('leads with the session the edition is named after', () => {
		expect(vm.groups.map((g) => g.id)).toEqual(['us_close', 'eu_close']);
		const ndx = vm.groups[0].cards[0];
		expect(ndx.level).toBe('25,029.33');
		expect(ndx.change).toBe(MINUS + '1,490.32');
		expect(ndx.changePct).toBe(MINUS + '5.62%');
		expect(ndx.meta).toBe('NDX · US');
		expect(ndx.direction).toBe('down');
		expect(ndx.spark).not.toBeNull();
		expect(ndx.label).toBe('Nasdaq 100, 25,029.33, down 5.62%');
		expect(vm.groups[0].cards[1].spark).not.toBeNull();
		expect(vm.groups[1].cards[0].spark).toBeNull();
	});

	it('quotes the 10-year in basis points, never its relative change', () => {
		const rates = vm.crossAsset.find((s) => s.title === 'Rates')!;
		expect(rates.rows[0].level).toBe('4.910%');
		expect(rates.rows[0].change).toBe(MINUS + '13.9 bp');
		expect(JSON.stringify(vm.crossAsset)).not.toContain('2.75');
		const commodities = vm.crossAsset.find((s) => s.title === 'Commodities')!;
		expect(commodities.rows[0]).toMatchObject({
			name: 'Brent crude',
			level: '$89.87',
			change: '+0.48%'
		});
	});

	it('never shows a yield without basis points moving by its relative change', () => {
		for (const lang of ['en', 'pt-PT']) {
			const e = edition();
			const tnx = e.instruments.find((i) => i.symbol === '^TNX')!;
			tnx.changeBps = null;
			const rates = editionPageVM(brief(), e, lang, editionStrings(lang)).crossAsset.find(
				(s) => s.rows[0]?.symbol === '^TNX'
			)!;
			expect(rates.rows[0].change).toBe('');
			expect(rates.rows[0].direction).toBe('flat');
			expect(rates.rows[0].label).not.toMatch(/unchanged|sem alteração/);
			expect(JSON.stringify(rates)).not.toMatch(/2[.,]75/);
		}
	});

	it('charts every series as percent from the previous close, with a data table', () => {
		const chart = vm.chart!;
		expect(chart.series.map((s) => s.name)).toEqual(['Nasdaq 100', 'S&P 500']);
		expect(chart.series[0].last).toBe(MINUS + '5.62%');
		expect(chart.timezoneLabel).toBe('ET');
		expect(chart.xTicks[0].label).toBe('10:00');
		expect(chart.table.columns).toEqual(['Time (ET)', 'Nasdaq 100', 'S&P 500']);
		expect(chart.table.rows[0]).toEqual(['09:30', MINUS + '0.07%', MINUS + '0.08%']);
		expect(chart.table.rows.at(-1)![0]).toBe('16:00');
		expect(chart.description).toContain('09:30–16:00 ET');
	});

	it('splits the lead story from the ranked developments and lists cited sources once', () => {
		expect(vm.lead?.text).toBe('Nvidia led the selloff.');
		expect(vm.lead?.sourceURL).toBe('https://www.cnbc.com/a');
		expect(vm.developments.map((d) => d.rank)).toEqual([2, 3]);
		expect(vm.sources).toEqual([
			{
				host: 'cnbc.com',
				url: 'https://www.cnbc.com/a',
				publisher: 'cnbc.com',
				title: '',
				published: '',
				unverified: false
			}
		]);
	});

	it('names what is missing instead of inventing it', () => {
		expect(vm.missing).toEqual(['Dow Jones — intraday chart', 'Hang Seng — quote']);
	});
});

describe('headline mover selection', () => {
	it('names the largest mover in the direction of the session', () => {
		const up = brief({
			groups: [
				{
					id: 'us_close',
					title: 'Wall Street closed higher',
					tone: 'up',
					rows: [
						{
							symbol: '^NDX',
							flag: '',
							name: 'Nasdaq 100',
							level: '1',
							change: '1.60%',
							direction: 'down'
						},
						{
							symbol: '^GSPC',
							flag: '',
							name: 'S&P 500',
							level: '1',
							change: '0.60%',
							direction: 'up'
						},
						{
							symbol: '^DJI',
							flag: '',
							name: 'Dow Jones',
							level: '1',
							change: '1.50%',
							direction: 'up'
						}
					]
				}
			]
		});
		expect(editionPageVM(up, null, 'en', t).headline).toBe(
			'Wall Street closes higher as the Dow Jones gains 1.50%'
		);
	});
});

describe('editionPageVM for a legacy brief (no edition)', () => {
	const vm = editionPageVM(brief(), null, 'en', t);

	it('still renders the published levels, without numbers it does not have', () => {
		expect(vm.hasEdition).toBe(false);
		expect(vm.editionId).toBe(editionId('2026-11-20', 'evening'));
		expect(vm.revision).toBe(0);
		const ndx = vm.groups[0].cards[0];
		expect(ndx.level).toBe('25,029');
		expect(ndx.change).toBe('');
		expect(ndx.changePct).toBe(MINUS + '5.61%');
		expect(ndx.spark).toBeNull();
		expect(vm.chart).toBeNull();
		expect(vm.crossAsset).toEqual([]);
		expect(vm.dataAsOfTime).toBe('');
		expect(vm.missing).toEqual([]);
	});

	it('writes its headline from the published strings', () => {
		expect(vm.headline).toBe('Wall Street closes lower as the Nasdaq 100 falls 5.61%');
	});

	it('treats a morning brief as The Open, with earnings separate', () => {
		const morning = editionPageVM(
			brief({
				slot: 'morning',
				groups: [
					{
						id: 'us_futures',
						title: 'US futures higher',
						tone: 'up',
						rows: [
							{
								symbol: 'NQ=F',
								flag: '',
								name: 'Nasdaq 100',
								level: '25,100',
								change: '0.40%',
								direction: 'up'
							}
						]
					},
					{
						id: 'eu_open',
						title: 'European open higher',
						tone: 'up',
						rows: [
							{
								symbol: '^GDAXI',
								flag: '',
								name: 'DAX',
								level: '24,900',
								change: '0.80%',
								direction: 'up'
							}
						]
					}
				],
				stories: [],
				notes: [
					{ kind: 'highlight', text: 'Asia rose.', tickers: [], sourceHost: '' },
					{ kind: 'earnings', text: 'PEP reports.', tickers: ['PEP'], sourceHost: '' },
					{ kind: 'highlight', text: 'Oil steady.', tickers: [], sourceHost: '' }
				]
			}),
			null,
			'en',
			t
		);
		expect(morning.editionName).toBe('The Open');
		expect(morning.editionId).toBe('MI-2026-11-20-O');
		expect(morning.groups.map((g) => g.id)).toEqual(['eu_open', 'us_futures']);
		expect(morning.headline).toBe('European stocks open higher as the DAX gains 0.80%');
		expect(morning.lead?.text).toBe('Asia rose.');
		expect(morning.developments.map((d) => d.text)).toEqual(['Oil steady.']);
		expect(morning.earnings.map((d) => d.text)).toEqual(['PEP reports.']);
	});
});

describe('headlineFor', () => {
	it('writes Portuguese', () => {
		expect(
			headlineFor({ groupId: 'us_close', tone: 'down', name: 'Nasdaq 100', pct: -5.61 }, 'pt-PT')
		).toBe('Wall Street fecha em queda, com o Nasdaq 100 a cair 5,61%');
		expect(headlineFor({ groupId: 'eu_open', tone: 'up', name: 'DAX', pct: 0.8 }, 'pt-PT')).toBe(
			'Bolsas europeias abrem em alta, com o DAX a ganhar 0,80%'
		);
	});

	it('says mixed when the session is mixed', () => {
		expect(
			headlineFor({ groupId: 'us_close', tone: 'flat', name: 'Dow Jones', pct: 0.1 }, 'en')
		).toBe('Wall Street ends mixed; Dow Jones +0.10%');
	});

	it('never names a mover going against the session', () => {
		expect(
			headlineFor({ groupId: 'us_close', tone: 'up', name: 'Nasdaq 100', pct: -1.6 }, 'en')
		).toBe('Wall Street closes higher; Nasdaq 100 ' + MINUS + '1.60%');
	});

	it('never makes a future the index it tracks', () => {
		expect(
			headlineFor({ groupId: 'us_futures', tone: 'down', name: 'Nasdaq 100', pct: -0.4 }, 'en')
		).toBe('US futures point lower; Nasdaq 100 ' + MINUS + '0.40%');
	});
});

/** The S1-era fixture's page, pinned before S8: existing fields as they were, new fields empty. */
const LEGACY_PINNED = {
	kind: 'close',
	editionName: 'The Close',
	editionId: 'MI-2026-11-20-C',
	revision: 1,
	dateLong: '20 November 2026',
	headline: 'Wall Street closes lower as the Nasdaq 100 falls 5.62%',
	dek: '',
	publishedTime: '22:33',
	dataAsOfTime: '21:10',
	degraded: false,
	groups: [
		{
			id: 'us_close',
			title: 'Wall Street closed lower',
			cards: [
				{
					symbol: '^NDX',
					name: 'Nasdaq 100',
					meta: 'NDX · US',
					level: '25,029.33',
					change: '−1,490.32',
					changePct: '−5.62%',
					direction: 'down',
					label: 'Nasdaq 100, 25,029.33, down 5.62%',
					spark: {
						path: 'M0 2.4 L50 15.5 L100 30',
						baseline: 2
					},
					asOf: '21:10',
					session: '',
					dayRange: '',
					yearRange: ''
				},
				{
					symbol: '^GSPC',
					name: 'S&P 500',
					meta: 'GSPC · US',
					level: '6,910.12',
					change: '−265.39',
					changePct: '−3.70%',
					direction: 'down',
					label: 'S&P 500, 6,910.12, down 3.70%',
					spark: {
						path: 'M0 2.6 L100 30',
						baseline: 2
					},
					asOf: '21:10',
					session: '',
					dayRange: '',
					yearRange: ''
				}
			]
		},
		{
			id: 'eu_close',
			title: 'Europe closed lower',
			cards: [
				{
					symbol: '^GDAXI',
					name: 'DAX',
					meta: 'GDAXI · DE',
					level: '24,803.20',
					change: '−661.27',
					changePct: '−2.60%',
					direction: 'down',
					label: 'DAX, 24,803.20, down 2.60%',
					spark: null,
					asOf: '16:35',
					session: '',
					dayRange: '',
					yearRange: ''
				}
			]
		}
	],
	chart: {
		title: 'US session, from the previous close',
		description: 'Nasdaq 100 −5.62%, S&P 500 −3.70% (09:30–16:00 ET).',
		series: [
			{
				symbol: '^NDX',
				name: 'Nasdaq 100',
				tone: 'line',
				path: 'M48 14.5 L315.7 102.5 L628 199.3',
				last: '−5.62%',
				direction: 'down'
			},
			{
				symbol: '^GSPC',
				name: 'S&P 500',
				tone: 'alt',
				path: 'M48 14.6 L628 135.3',
				last: '−3.70%',
				direction: 'down'
			}
		],
		yTicks: [
			{
				y: 212,
				label: '−6.0%'
			},
			{
				y: 145.3,
				label: '−4.0%'
			},
			{
				y: 78.7,
				label: '−2.0%'
			},
			{
				y: 12,
				label: '0.0%'
			}
		],
		xTicks: [
			{
				x: 92.6,
				label: '10:00'
			},
			{
				x: 181.8,
				label: '11:00'
			},
			{
				x: 271.1,
				label: '12:00'
			},
			{
				x: 360.3,
				label: '13:00'
			},
			{
				x: 449.5,
				label: '14:00'
			},
			{
				x: 538.8,
				label: '15:00'
			},
			{
				x: 628,
				label: '16:00'
			}
		],
		zero: null,
		table: {
			columns: ['Time (ET)', 'Nasdaq 100', 'S&P 500'],
			rows: [
				['09:30', '−0.07%', '−0.08%'],
				['10:00', '−0.07%', '−0.08%'],
				['10:30', '−0.07%', '−0.08%'],
				['11:00', '−0.07%', '−0.08%'],
				['11:30', '−0.07%', '−0.08%'],
				['12:00', '−0.07%', '−0.08%'],
				['12:30', '−2.71%', '−0.08%'],
				['13:00', '−2.71%', '−0.08%'],
				['13:30', '−2.71%', '−0.08%'],
				['14:00', '−2.71%', '−0.08%'],
				['14:30', '−2.71%', '−0.08%'],
				['15:00', '−2.71%', '−0.08%'],
				['15:30', '−2.71%', '−0.08%'],
				['16:00', '−5.62%', '−3.70%']
			]
		},
		timezoneLabel: 'ET'
	},
	lead: {
		rank: 1,
		kind: 'story',
		text: 'Nvidia led the selloff.',
		tickers: ['NVDA'],
		sourceHost: 'cnbc.com',
		sourceURL: 'https://www.cnbc.com/a',
		headline: '',
		category: '',
		why: '',
		anchor: ''
	},
	developments: [
		{
			rank: 2,
			kind: 'story',
			text: 'Yields eased.',
			tickers: [],
			sourceHost: '',
			sourceURL: '',
			headline: '',
			category: '',
			why: '',
			anchor: ''
		},
		{
			rank: 3,
			kind: 'story',
			text: 'Oil rose.',
			tickers: [],
			sourceHost: 'cnbc.com',
			sourceURL: 'https://www.cnbc.com/b',
			headline: '',
			category: '',
			why: '',
			anchor: ''
		}
	],
	earnings: [],
	crossAsset: [
		{
			title: 'Rates',
			rows: [
				{
					symbol: '^TNX',
					name: 'US 10-year Treasury yield',
					section: 'Rates',
					level: '4.910%',
					change: '−13.9 bp',
					direction: 'down',
					label: 'US 10-year Treasury yield, 4.910%, down 13.9 bp'
				}
			]
		},
		{
			title: 'Commodities',
			rows: [
				{
					symbol: 'BZ=F',
					name: 'Brent crude',
					section: 'Commodities',
					level: '$89.87',
					change: '+0.48%',
					direction: 'up',
					label: 'Brent crude, $89.87, up 0.48%'
				}
			]
		}
	],
	sources: [
		{
			host: 'cnbc.com',
			url: 'https://www.cnbc.com/a',
			publisher: 'cnbc.com',
			title: '',
			published: '',
			unverified: false
		}
	],
	missing: ['Dow Jones — intraday chart', 'Hang Seng — quote'],
	hasEdition: true,
	sessionNotes: [],
	regime: '',
	read: '',
	watch: [],
	hasWhy: false,
	catalysts: [],
	catalystsDate: '',
	provenance: null,
	analysisNote: false,
	moversHTML: ''
};

describe('TestLegacyEditionUnchanged', () => {
	it('renders an S1-era edition exactly as before, with every new field empty', () => {
		expect(editionPageVM(brief(), edition(), 'en', t)).toEqual(LEGACY_PINNED);
	});
});

const MID = '–';

describe('scorecard session and ranges', () => {
	const e = edition();
	Object.assign(e.instruments[0], {
		session: 'closed',
		dayLow: 24810.12,
		dayHigh: 25120.4,
		yearLow: 19000,
		yearHigh: 26300.5
	});
	const dax = (lang: string) =>
		editionPageVM(brief(), e, lang, editionStrings(lang)).groups[1].cards[0];

	it('formats the session tag and both ranges in en', () => {
		expect(dax('en').session).toBe('Market closed');
		expect(dax('en').dayRange).toBe(`Day 24,810.12${MID}25,120.40`);
		expect(dax('en').yearRange).toBe(`52-wk 19,000.00${MID}26,300.50`);
	});

	it('formats them in pt-PT', () => {
		expect(dax('pt-PT').session).toBe('Mercado fechado');
		expect(dax('pt-PT').dayRange).toBe(`Dia 24.810,12${MID}25.120,40`);
	});

	it('tags an early close and ignores any other session', () => {
		e.instruments[0].session = 'early_close';
		expect(dax('en').session).toBe('Early close');
		e.instruments[0].session = 'weird';
		expect(dax('en').session).toBe('');
		e.instruments[0].session = 'closed';
	});

	it('leaves a range empty unless both ends are present', () => {
		const one = edition();
		Object.assign(one.instruments[0], { dayLow: 1, yearHigh: 9 });
		const card = editionPageVM(brief(), one, 'en', t).groups[1].cards[0];
		expect(card.dayRange).toBe('');
		expect(card.yearRange).toBe('');
	});

	it('appends the tag and ranges to the spoken label', () => {
		expect(dax('en').label).toContain('Market closed');
		expect(dax('en').label).toContain('day range 24,810.12');
	});

	it('speaks the ranges in words, leaving the visible text as it is', () => {
		expect(dax('en').label).toContain(
			'day range 24,810.12 to 25,120.40, 52-week range 19,000.00 to 26,300.50'
		);
		expect(dax('en').label).not.toContain(MID);
		expect(dax('pt-PT').label).toContain(
			'intervalo do dia 24.810,12 a 25.120,40, intervalo de 52 semanas 19.000,00 a 26.300,50'
		);
		expect(dax('pt-PT').label).not.toContain(MID);
		expect(dax('en').dayRange).toBe(`Day 24,810.12${MID}25,120.40`);
		expect(dax('pt-PT').yearRange).toBe(`52 sem. 19.000,00${MID}26.300,50`);
	});
});

describe('crossAsset classes', () => {
	const e = edition();
	const add = (symbol: string, assetClass: string, unit: string, last: number, precision = 2) =>
		e.instruments.push({
			symbol,
			name: symbol,
			assetClass,
			region: '',
			unit,
			precision,
			last,
			previousClose: last,
			change: 0,
			changePct: 1.5,
			asOf: '2026-11-20T21:00:00Z',
			source: 'yahoo'
		});
	add('GC=F', 'commodity', 'usd_oz', 4012.3);
	add('EURUSD=X', 'fx', 'fx', 1.0975, 4);
	add('DX-Y.NYB', 'fx', 'points', 99.12);
	add('^VIX', 'volatility', 'points', 16.42);
	add('BTC-USD', 'crypto', 'usd', 97412, 0);
	add('^KS11', 'index', 'points', 2500.5);
	const sections = editionPageVM(brief(), e, 'en', t).crossAsset;
	const row = (sym: string) => sections.flatMap((s) => s.rows).find((r) => r.symbol === sym);

	it('orders sections Rates, Currencies, Commodities, Volatility, Crypto, Asia', () => {
		expect(sections.map((s) => s.title)).toEqual([
			'Rates',
			'Currencies',
			'Commodities',
			'Volatility',
			'Crypto',
			'Asia'
		]);
	});

	it('formats each unit', () => {
		expect(row('GC=F')?.level).toBe('$4,012.30');
		expect(row('EURUSD=X')?.level).toBe('1.0975');
		expect(row('DX-Y.NYB')?.level).toBe('99.12');
		expect(row('^VIX')?.level).toBe('16.42');
		expect(row('BTC-USD')?.level).toBe('$97,412');
		expect(row('BTC-USD')?.change).toBe('+1.50%');
		expect(row('EURUSD=X')?.name).toBe('EUR/USD');
	});

	it('uses the decimal comma in pt-PT', () => {
		const pt = editionPageVM(brief(), e, 'pt-PT', editionStrings('pt-PT')).crossAsset;
		expect(pt.flatMap((s) => s.rows).find((r) => r.symbol === 'EURUSD=X')?.level).toBe('1,0975');
	});

	it('lands every ungrouped instrument of every backend asset class in a section', () => {
		const all = edition();
		const put = (symbol: string, assetClass: string, unit: string, group?: string) =>
			all.instruments.push({
				symbol,
				name: symbol,
				assetClass,
				region: '',
				group,
				unit,
				precision: 2,
				last: 10,
				previousClose: 10,
				change: 0,
				changePct: 0.5,
				changeBps: assetClass === 'rate' ? 1.2 : undefined,
				asOf: '2026-11-20T21:00:00Z',
				source: 'yahoo'
			});
		put('NQ=F', 'future', 'points', 'us_futures');
		put('^N225', 'index', 'points');
		put('^FVX', 'rate', 'percent');
		put('GC=F', 'commodity', 'usd_oz');
		put('DX-Y.NYB', 'fx', 'points');
		put('EURUSD=X', 'fx', 'fx');
		put('USDJPY=X', 'fx', 'fx');
		put('^VIX', 'volatility', 'points');
		put('BTC-USD', 'crypto', 'usd');
		expect([...new Set(all.instruments.map((i) => i.assetClass))].sort()).toEqual([
			'commodity',
			'crypto',
			'future',
			'fx',
			'index',
			'rate',
			'volatility'
		]);
		const ungrouped = all.instruments.filter((i) => !i.group).map((i) => i.symbol);
		const shown = editionPageVM(brief(), all, 'en', t).crossAsset.flatMap((s) =>
			s.rows.map((r) => r.symbol)
		);
		expect(shown.sort()).toEqual(ungrouped.sort());
	});

	it('drops empty sections', () => {
		expect(editionPageVM(brief(), edition(), 'en', t).crossAsset.map((s) => s.title)).toEqual([
			'Rates',
			'Commodities'
		]);
	});
});

describe('curve row', () => {
	it('closes the Rates section with the 5s10s curve', () => {
		const e = edition();
		e.curve = { name: '5s10s', bps: 42.13, changeBps: 1.3, asOf: '2026-11-20T21:00:00Z' };
		const rates = editionPageVM(brief(), e, 'en', t).crossAsset[0];
		const last = rates.rows[rates.rows.length - 1];
		expect(rates.title).toBe('Rates');
		expect(last.name).toBe('US 5s10s curve');
		expect(last.level).toBe('42.1\u00a0bp');
		expect(last.change).toBe('+1.3\u00a0bp');
		expect(last.direction).toBe('up');
	});

	it('gives the curve level the same unit as its move in pt-PT', () => {
		const e = edition();
		e.curve = { name: '5s10s', bps: 42.13, changeBps: -1.3, asOf: '2026-11-20T21:00:00Z' };
		const rates = editionPageVM(brief(), e, 'pt-PT', editionStrings('pt-PT')).crossAsset[0];
		const last = rates.rows[rates.rows.length - 1];
		expect(last.level).toBe('42,1\u00a0p.b.');
		expect(last.change).toBe('\u22121,3\u00a0p.b.');
	});

	it('creates the Rates section when the curve is the only rate', () => {
		const e = edition();
		e.instruments = e.instruments.filter((i) => i.assetClass !== 'rate');
		e.curve = { name: '5s10s', bps: -3, changeBps: -0.5, asOf: '' };
		const rates = editionPageVM(brief(), e, 'en', t).crossAsset[0];
		expect(rates.rows.map((r) => r.name)).toEqual(['US 5s10s curve']);
		expect(rates.rows[0].direction).toBe('down');
	});
});

describe('session notes', () => {
	const sessions = (list: NonNullable<EditionDTO['marketSessions']>, lang = 'en') => {
		const e = edition();
		e.marketSessions = list;
		return editionPageVM(brief(), e, lang, editionStrings(lang)).sessionNotes;
	};

	it('names a closed market and its holiday', () => {
		const s = [{ market: 'nyse', status: 'closed', name: 'Thanksgiving Day' }];
		expect(sessions(s)).toEqual(['NYSE closed today: Thanksgiving Day']);
		expect(sessions(s, 'pt-PT')).toEqual(['NYSE: sem sessão hoje (Thanksgiving Day)']);
	});

	it('gives an early close its Lisbon time, or none when unverified', () => {
		expect(
			sessions([
				{ market: 'nyse', status: 'early_close', name: 'x', closeAt: '2026-11-27T18:00:00Z' }
			])
		).toEqual(['NYSE closes early, at 18:00 (Lisbon time)']);
		expect(sessions([{ market: 'sifma', status: 'early_close', name: 'x' }])).toEqual([
			'US bond market closes early today'
		]);
	});

	it('falls back to the key for an unknown market and is empty without sessions', () => {
		expect(sessions([{ market: 'lse', status: 'closed', name: 'Bank Holiday' }])).toEqual([
			'lse closed today: Bank Holiday'
		]);
		expect(editionPageVM(brief(), edition(), 'en', t).sessionNotes).toEqual([]);
	});

	it('falls back to the key for a market named like an Object property', () => {
		expect(sessions([{ market: 'toString', status: 'closed', name: 'X' }])).toEqual([
			'toString closed today: X'
		]);
		expect(sessions([{ market: 'constructor', status: 'early_close', name: 'x' }])).toEqual([
			'constructor closes early today'
		]);
	});

	it('prints the backend text literally, in one pass', () => {
		expect(sessions([{ market: 'nyse', status: 'closed', name: 'Veterans $& Day' }])).toEqual([
			'NYSE closed today: Veterans $& Day'
		]);
		expect(sessions([{ market: 'odd %n %t', status: 'closed', name: 'Holiday' }])).toEqual([
			'odd %n %t closed today: Holiday'
		]);
		expect(
			sessions([
				{ market: '$& %t', status: 'early_close', name: 'x', closeAt: '2026-11-27T18:00:00Z' }
			])
		).toEqual(['$& %t closes early, at 18:00 (Lisbon time)']);
	});
});

describe('missing reasons', () => {
	const missing = (reasons: Record<string, string>, lang = 'en') => {
		const e = edition();
		e.quality.missing = ['quote:^GDAXI', 'series:^DJI'];
		e.quality.missingReasons = reasons;
		return editionPageVM(brief(), e, lang, editionStrings(lang)).missing;
	};

	it('appends a known reason', () => {
		expect(missing({ 'quote:^GDAXI': 'holiday' })).toEqual([
			'DAX — quote (market holiday)',
			'Dow Jones — intraday chart'
		]);
		expect(missing({ 'series:^DJI': 'no_bars' }, 'pt-PT')[1]).toContain('(sem dados intradiários)');
	});

	it('adds no suffix for an unknown reason', () => {
		expect(missing({ 'quote:^GDAXI': 'whatever' })[0]).toBe('DAX — quote');
	});

	it('adds no suffix for a reason named like an Object property', () => {
		expect(missing({ 'quote:^GDAXI': 'constructor' })[0]).toBe('DAX — quote');
		expect(missing({ 'quote:^GDAXI': 'toString' }, 'pt-PT')[0]).toBe('DAX — cotação');
	});

	describe('a bare key without a colon', () => {
		const bare = (keys: string[], reasons: Record<string, string>, lang = 'en') => {
			const e = edition();
			e.quality.missing = keys;
			e.quality.missingReasons = reasons;
			return editionPageVM(brief(), e, lang, editionStrings(lang)).missing;
		};

		it('names movers in English, with its reason', () => {
			expect(bare(['movers'], { movers: 'unavailable' })).toEqual([
				'Large-cap movers (provider unavailable)'
			]);
		});

		it('names movers in Portuguese, with its reason', () => {
			expect(bare(['movers'], { movers: 'unavailable' }, 'pt-PT')).toEqual([
				'Maiores variações (grandes empresas) (fornecedor indisponível)'
			]);
		});

		it('shows an unknown bare key as it is', () => {
			expect(bare(['foo'], {})).toEqual(['foo']);
		});

		it('never reads a bare key as an Object property', () => {
			expect(bare(['constructor'], {})).toEqual(['constructor']);
		});
	});
});

function narrative(overrides: Partial<NarrativeDTO> = {}): NarrativeDTO {
	return {
		regime: 'Risk-off: growth fears lead rates and equities.',
		read: 'Chipmakers led the selloff while Treasuries rallied.',
		watch: ['US CPI on Tuesday', 'Nvidia guidance'],
		items: [
			{
				kind: 'story',
				category: 'equities',
				headline: 'Nvidia drags the Nasdaq lower',
				summary: 'Chipmakers fell after soft guidance.',
				whyItMatters: 'AI spending carried the index this year.',
				tickers: ['NVDA'],
				sourceUrl: 'https://www.reuters.com/markets/a'
			},
			{
				kind: 'earnings',
				category: 'equities',
				headline: 'PepsiCo beats',
				summary: 'Revenue topped estimates.',
				whyItMatters: '',
				tickers: ['PEP'],
				sourceUrl: ''
			},
			{
				kind: 'story',
				category: 'rates_macro',
				headline: 'Treasury yields ease',
				summary: 'The 10-year fell 14 bp.',
				whyItMatters: '',
				tickers: [],
				sourceUrl: ''
			}
		],
		...overrides
	};
}

const EARNINGS_NOTE = {
	kind: 'earnings',
	text: 'PEP reports.',
	tickers: ['PEP'],
	sourceHost: ''
};

describe('narrative stories', () => {
	const withEarnings = brief({ notes: [EARNINGS_NOTE] });
	const vm = editionPageVM(withEarnings, edition(), 'en', t, narrative());

	it('leads with the first narrative item: headline, summary, category and why', () => {
		expect(vm.lead).toEqual({
			rank: 1,
			kind: 'story',
			text: 'Chipmakers fell after soft guidance.',
			headline: 'Nvidia drags the Nasdaq lower',
			category: 'Equities',
			why: 'AI spending carried the index this year.',
			// The heading a mover's catalyst links to: the backend's index 0.
			anchor: 'mi-story-0',
			tickers: ['NVDA'],
			sourceHost: 'reuters.com',
			sourceURL: 'https://www.reuters.com/markets/a'
		});
	});

	it('ranks the other non-earnings items as developments, in model order', () => {
		expect(vm.developments).toEqual([
			{
				rank: 2,
				kind: 'story',
				text: 'The 10-year fell 14 bp.',
				headline: 'Treasury yields ease',
				category: 'Rates & macro',
				why: '',
				// Position 2: the earnings item before it keeps its place.
				anchor: 'mi-story-2',
				tickers: [],
				sourceHost: '',
				sourceURL: ''
			}
		]);
	});

	it('keeps earnings from the legacy notes', () => {
		expect(vm.earnings.map((s) => s.text)).toEqual(['PEP reports.']);
		expect(vm.earnings[0].headline).toBe('');
	});

	it('flags why it matters and carries the analysis strings', () => {
		expect(vm.hasWhy).toBe(true);
		expect(vm.regime).toBe('Risk-off: growth fears lead rates and equities.');
		expect(vm.read).toBe('Chipmakers led the selloff while Treasuries rallied.');
		expect(vm.watch).toEqual(['US CPI on Tuesday', 'Nvidia guidance']);
	});

	it('localizes the category in pt-PT', () => {
		const pt = editionPageVM(
			withEarnings,
			edition(),
			'pt-PT',
			editionStrings('pt-PT'),
			narrative()
		);
		expect(pt.lead?.category).toBe('Ações');
		expect(pt.developments[0].category).toBe('Taxas e macro');
	});

	it('has no why flag when no shown story has one', () => {
		const n = narrative();
		n.items[0].whyItMatters = '';
		expect(editionPageVM(brief(), edition(), 'en', t, n).hasWhy).toBe(false);
	});

	it('leaves an unknown category blank, even one named like an Object property', () => {
		const n = narrative();
		n.items[0].category = 'constructor';
		n.items[2].category = '';
		const v = editionPageVM(brief(), edition(), 'en', t, n);
		expect(v.lead?.category).toBe('');
		expect(v.developments[0].category).toBe('');
	});
});

describe('narrative fallback', () => {
	const legacy = editionPageVM(brief(), edition(), 'en', t);

	it('builds the stories from the legacy items when the narrative has none', () => {
		const vm = editionPageVM(brief(), edition(), 'en', t, narrative({ items: [] }));
		expect(vm.lead).toEqual(legacy.lead);
		expect(vm.developments).toEqual(legacy.developments);
		expect(vm.regime).toBe('Risk-off: growth fears lead rates and equities.');
		expect(vm.read).toBe('Chipmakers led the selloff while Treasuries rallied.');
		expect(vm.hasWhy).toBe(false);
	});

	it('builds them from the legacy items when the narrative has only earnings', () => {
		const vm = editionPageVM(
			brief(),
			edition(),
			'en',
			t,
			narrative({ items: [narrative().items[1]] })
		);
		expect(vm.lead).toEqual(legacy.lead);
		expect(vm.developments).toEqual(legacy.developments);
		expect(vm.regime).not.toBe('');
		expect(vm.read).not.toBe('');
	});
});

describe('legacy narrative', () => {
	it('leaves every analysis field empty without a narrative', () => {
		const vm = editionPageVM(brief(), edition(), 'en', t, null);
		expect(vm.regime).toBe('');
		expect(vm.read).toBe('');
		expect(vm.watch).toEqual([]);
		expect(vm.catalysts).toEqual([]);
		expect(vm.catalystsDate).toBe('');
		expect(vm.hasWhy).toBe(false);
		for (const s of [vm.lead!, ...vm.developments, ...vm.earnings]) expect(s.headline).toBe('');
	});
});

// From the short-date tables in strings.ts, not Intl (Node and Bun differ for pt-PT).
const MON_23_EN = 'Mon 23 Nov';
const MON_23_PT = 'seg., 23 nov.';
const TUE_24_EN = 'Tue 24 Nov';

describe('catalysts', () => {
	const cat = (c: Partial<CatalystDTO>): CatalystDTO => ({
		key: 'ecb',
		date: '2026-11-23',
		timezone: 'Europe/Berlin',
		source: 'calendar',
		...c
	});
	const page = (list: CatalystDTO[], lang = 'en') => {
		const e = edition();
		e.catalysts = list;
		return editionPageVM(brief(), e, lang, editionStrings(lang));
	};

	it('puts the ECB at its Lisbon time under one date', () => {
		const vm = page([cat({ time: '14:15' })]);
		expect(vm.catalysts).toEqual([
			{ date: '', time: '13:15', note: '', title: 'ECB rate decision' }
		]);
		expect(vm.catalystsDate).toBe(MON_23_EN);
		const pt = page([cat({ time: '14:15' })], 'pt-PT');
		expect(pt.catalysts[0].title).toBe('Decisão de taxas do BCE');
		expect(pt.catalystsDate).toBe(MON_23_PT);
	});

	it('converts New York and Shanghai times to Lisbon, across midnight', () => {
		const vm = page([
			cat({ key: 'us_cpi', date: '2026-11-24', time: '08:30', timezone: 'America/New_York' }),
			cat({ key: 'china_cpi', date: '2026-11-24', time: '09:30', timezone: 'Asia/Shanghai' })
		]);
		expect(vm.catalysts.map((c) => [c.time, c.title])).toEqual([
			['01:30', 'China CPI'],
			['13:30', 'US CPI']
		]);
		expect(vm.catalystsDate).toBe(TUE_24_EN);
	});

	it('says the time is not fixed for an untimed release', () => {
		const boj = cat({ key: 'boj', timezone: 'Asia/Tokyo' });
		expect(page([boj]).catalysts).toEqual([
			{ date: '', time: '', note: 'Time not fixed', title: 'Bank of Japan rate decision' }
		]);
		expect(page([boj], 'pt-PT').catalysts[0].note).toBe('Hora por confirmar');
	});

	it('gives earnings their session note and the company in the title', () => {
		const nvda = cat({
			key: 'earnings',
			symbol: 'NVDA',
			session: 'after_close',
			timezone: 'America/New_York',
			source: 'earnings'
		});
		expect(page([nvda]).catalysts[0]).toEqual({
			date: '',
			time: '',
			note: 'After the close',
			title: 'NVDA earnings'
		});
		expect(page([nvda], 'pt-PT').catalysts[0]).toMatchObject({
			note: 'Após o fecho',
			title: 'Resultados de NVDA'
		});
		expect(
			page([
				{ ...nvda, session: 'before_open' },
				{ ...nvda, session: 'during' }
			]).catalysts.map((c) => c.note)
		).toEqual(['Before the open', 'During the session']);
	});

	it('dates every row when the catalysts span two dates', () => {
		const vm = page([
			cat({ time: '14:15' }),
			cat({ key: 'us_cpi', date: '2026-11-24', time: '08:30', timezone: 'America/New_York' })
		]);
		expect(vm.catalystsDate).toBe('');
		expect(vm.catalysts.map((c) => c.date)).toEqual([MON_23_EN, TUE_24_EN]);
	});

	it('dates a timed release by its Lisbon day, not its own zone', () => {
		const jp = cat({ key: 'japan_cpi', date: '2026-11-27', time: '08:30', timezone: 'Asia/Tokyo' });
		const vm = page([jp]);
		expect(vm.catalysts).toEqual([{ date: '', time: '23:30', note: '', title: 'Japan CPI' }]);
		expect(vm.catalystsDate).toBe('Thu 26 Nov');
		expect(page([jp], 'pt-PT').catalystsDate).toBe('qui., 26 nov.');
	});

	it('dates each row when a release lands on another Lisbon day than its own', () => {
		const vm = page([
			cat({ key: 'japan_cpi', date: '2026-11-27', time: '08:30', timezone: 'Asia/Tokyo' }),
			cat({ date: '2026-11-27', time: '14:15' }),
			cat({ key: 'boj', date: '2026-11-27', timezone: 'Asia/Tokyo' })
		]);
		expect(vm.catalystsDate).toBe('');
		expect(vm.catalysts.map((c) => [c.date, c.time || c.note])).toEqual([
			['Thu 26 Nov', '23:30'],
			['Fri 27 Nov', '13:15'],
			['Fri 27 Nov', 'Time not fixed']
		]);
	});

	it('orders the rows by Lisbon day, then time, untimed last in backend order', () => {
		const vm = page([
			cat({ key: 'boj', date: '2026-11-27', timezone: 'Asia/Tokyo' }),
			cat({ key: 'us_cpi', date: '2026-11-27', time: '08:30', timezone: 'America/New_York' }),
			cat({ key: 'china_cpi', date: '2026-11-27', time: '09:30', timezone: 'Asia/Shanghai' }),
			cat({ key: 'japan_cpi', date: '2026-11-27', time: '08:30', timezone: 'Asia/Tokyo' })
		]);
		expect(vm.catalysts.map((c) => [c.date, c.time || c.note, c.title])).toEqual([
			['Thu 26 Nov', '23:30', 'Japan CPI'],
			['Fri 27 Nov', '01:30', 'China CPI'],
			['Fri 27 Nov', '13:30', 'US CPI'],
			['Fri 27 Nov', 'Time not fixed', 'Bank of Japan rate decision']
		]);
	});

	it('puts the earlier of two releases on one day first, whatever the backend order', () => {
		const vm = page([
			cat({ date: '2026-12-03', time: '14:15' }),
			cat({ key: 'hicp_flash', date: '2026-12-03', time: '11:00' }),
			cat({ key: 'earnings', symbol: 'AAA', date: '2026-12-03', session: 'after_close' }),
			cat({ key: 'earnings', symbol: 'BBB', date: '2026-12-03', session: 'before_open' })
		]);
		expect(vm.catalysts.map((c) => [c.time || c.note, c.title])).toEqual([
			['10:00', 'Euro-area inflation flash (HICP)'],
			['13:15', 'ECB rate decision'],
			['After the close', 'AAA earnings'],
			['Before the open', 'BBB earnings']
		]);
	});

	it('falls back to the key for an unknown catalyst, even one named like an Object property', () => {
		expect(page([cat({ key: 'xyz' })]).catalysts[0].title).toBe('xyz');
		expect(page([cat({ key: 'constructor' })]).catalysts[0].title).toBe('constructor');
	});

	it('prints a symbol literally and treats a malformed time as untimed', () => {
		const vm = page([
			cat({ key: 'earnings', symbol: '$&', session: 'during' }),
			cat({ time: '25:99' }),
			Object.assign(cat({}), { time: 830 })
		]);
		expect(vm.catalysts[0].title).toBe('$& earnings');
		expect(vm.catalysts.slice(1).map((c) => [c.time, c.note])).toEqual([
			['', 'Time not fixed'],
			['', 'Time not fixed']
		]);
	});

	it('drops a catalyst whose date is not a calendar date', () => {
		const vm = page([
			cat({ key: 'boj', date: '2026-02-31', timezone: 'Asia/Tokyo' }),
			cat({ key: 'us_cpi', date: '2026-02-31', time: '08:30', timezone: 'America/New_York' }),
			cat({ time: '14:15' })
		]);
		expect(vm.catalysts).toEqual([
			{ date: '', time: '13:15', note: '', title: 'ECB rate decision' }
		]);
		expect(vm.catalystsDate).toBe(MON_23_EN);
	});

	it('is empty without catalysts or without an edition', () => {
		expect(page([]).catalysts).toEqual([]);
		expect(page([]).catalystsDate).toBe('');
		expect(editionPageVM(brief(), null, 'en', t, narrative()).catalysts).toEqual([]);
	});
});

describe('full sources and provenance', () => {
	const withEdition = (extra: Partial<EditionDTO>): EditionDTO => ({ ...edition(), ...extra });
	const srcs: EditionDTO['sources'] = [
		{
			url: 'https://www.reuters.com/a',
			publisher: 'Reuters',
			title: 'Chipmakers slide',
			publishedAt: '2026-11-20T18:00:00Z',
			via: 'search'
		},
		{ url: 'https://www.reuters.com/a', publisher: 'Reuters again', via: 'search' },
		{ url: 'https://www.ft.com/b', publisher: 'Financial Times', via: 'model' }
	];

	it('replaces the host list with the cited sources, once per URL', () => {
		const vm = editionPageVM(brief(), withEdition({ sources: srcs }), 'en', t);
		expect(vm.sources).toEqual([
			{
				host: 'reuters.com',
				url: 'https://www.reuters.com/a',
				publisher: 'Reuters',
				title: 'Chipmakers slide',
				published: '20 November 2026',
				unverified: false
			},
			{
				host: 'ft.com',
				url: 'https://www.ft.com/b',
				publisher: 'Financial Times',
				title: '',
				published: '',
				unverified: true
			}
		]);
	});

	it('leaves the published date blank when it is not a calendar date', () => {
		const bad = (publishedAt: string) =>
			editionPageVM(brief(), withEdition({ sources: [{ ...srcs[0], publishedAt }] }), 'en', t)
				.sources[0].published;
		expect(bad('2026-13-45')).toBe('');
		expect(bad('2026-02-30T10:00:00Z')).toBe('');
		expect(bad('2026-11-20')).toBe('20 November 2026');
	});

	it('keeps the host list when the edition has no sources', () => {
		const vm = editionPageVM(brief(), edition(), 'en', t);
		expect(vm.sources.map((s) => s.publisher)).toEqual(['cnbc.com']);
	});

	const prov = {
		attempts: [
			{ stage: 'write', model: 'claude-haiku-5-5', outcome: 'ok', durationMs: 41200 },
			{ stage: 'translate', model: 'claude-haiku-5-5', outcome: 'failed', durationMs: 9800 },
			{ model: 'm', outcome: 'ok', durationMs: 1000 }
		],
		webSearches: 4,
		droppedItems: { en: 2, 'pt-PT': 0 },
		untranslatedItems: 1,
		omittedAnalysis: 0,
		durationMs: 51000
	};

	it('prints attempts and counters in en', () => {
		const vm = editionPageVM(brief(), withEdition({ provenance: prov }), 'en', t);
		expect(vm.provenance).toEqual({
			attempts: [
				'Writing · claude-haiku-5-5 · ok · 41.2 s',
				'Translation · claude-haiku-5-5 · failed · 9.8 s',
				'Writing · m · ok · 1.0 s'
			],
			lines: [
				'Web searches: 4',
				'Total time: 51.0 s',
				'Sentences removed by the number check: 2',
				'Items removed in translation: 1'
			]
		});
	});

	it('prints attempts and counters in pt-PT, keyed by language', () => {
		const pt = editionStrings('pt-PT');
		const vm = editionPageVM(
			brief(),
			withEdition({
				provenance: { ...prov, droppedItems: { en: 0, 'pt-PT': 3 }, omittedAnalysis: 5 }
			}),
			'pt-PT',
			pt
		);
		expect(vm.provenance?.attempts[0]).toBe('Redação · claude-haiku-5-5 · ok · 41,2 s');
		expect(vm.provenance?.attempts[1]).toBe('Tradução · claude-haiku-5-5 · falhou · 9,8 s');
		expect(vm.provenance?.lines).toEqual([
			'Pesquisas na web: 4',
			'Tempo total: 51,0 s',
			'Frases removidas pela verificação de números: 3',
			'Itens removidos na tradução: 1',
			'Linhas de análise removidas: 5'
		]);
	});

	it('omits zero, missing and non-finite counters, never durationMs', () => {
		const vm = editionPageVM(
			brief(),
			withEdition({
				provenance: {
					attempts: [],
					webSearches: null,
					droppedItems: { __proto__: null, toString: 7 } as unknown as Record<string, number>,
					untranslatedItems: Number.NaN,
					durationMs: 0
				}
			}),
			'en',
			t
		);
		expect(vm.provenance).toEqual({ attempts: [], lines: ['Total time: 0.0 s'] });
	});

	it('is null without provenance, and the note follows the narrative', () => {
		expect(editionPageVM(brief(), edition(), 'en', t).provenance).toBeNull();
		expect(editionPageVM(brief(), edition(), 'en', t).analysisNote).toBe(false);
		const n: NarrativeDTO = { regime: 'r', read: '', watch: [], items: [] };
		expect(editionPageVM(brief(), edition(), 'en', t, n).analysisNote).toBe(true);
	});
});
