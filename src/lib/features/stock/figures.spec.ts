import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, apiJSON } from '#lib/server/api.js';
import { compactMoney, money } from '#lib/money.js';
import { loadForecast, loadPriceSeries, loadStockDetailViewModel } from './detail.server.js';
import {
	changeOf,
	countryName,
	exchangeName,
	marketCapText,
	newestFirst,
	priceCurrency,
	shareCountText
} from './figures.js';
import { loadStockDetailQuote } from './fragments.server.js';
import type { QuoteVM } from './detail.js';
import { loadStockPage } from './page.server.js';
import { GET as pollRoute } from '../../../routes/(app)/portfolio/[symbol]/quote/+server.js';

const api = vi.hoisted(() => ({ responses: new Map<string, unknown>() }));

vi.mock('#lib/server/api.js', () => ({
	apiJSON: vi.fn<(event: unknown, method: string, path: string) => Promise<unknown>>(
		(_event, _method, path) => {
			const answer = api.responses.get(path);
			return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
		}
	),
	// The holdings: "/v1/stocks?<portfolio>", or "/v1/stocks" for the default one, and
	// "/v1/stocks@<cursor>" for a later part. "<key>>" is the cursor that follows.
	apiFetch: vi.fn<
		(
			event: unknown,
			method: string,
			path: string,
			body?: unknown,
			options?: { query?: { portfolioListId?: string; cursor?: string } }
		) => Promise<Response>
	>((_event, _method, path, _body, options) => {
		const { portfolioListId, cursor } = options?.query ?? {};
		const key = cursor
			? `${path}@${cursor}`
			: path + (portfolioListId ? `?${portfolioListId}` : '');
		const answer = api.responses.get(key);
		if (answer instanceof Error && 'status' in answer)
			return Promise.resolve(new Response(null, { status: Number(answer.status) }));
		if (answer instanceof Error) return Promise.reject(answer);
		if (answer === undefined) return Promise.resolve(new Response(null, { status: 404 }));
		const next = api.responses.get(`${key}>`) as string | undefined;
		return Promise.resolve(
			Response.json(answer, { headers: next ? { 'x-next-cursor': next } : {} })
		);
	}),
	APIError: class extends Error {
		constructor(public status: number) {
			super('refused');
		}
	},
	isAPIError: (e: unknown) => e instanceof Error && 'status' in e
}));

const site = vi.hoisted(() => ({ publicAPIToken: '', publicBaseURL: 'https://site.example' }));
vi.mock('#lib/server/env.js', () => ({
	config: () => site,
	publicPagesEnabled: (cfg: typeof site) => cfg.publicAPIToken !== ''
}));

const MINUS = '−';

const event = { locals: { locale: 'en' } } as unknown as RequestEvent;

/** An answer of the API with an error status. */
const refused = (status: number) => Object.assign(new Error('refused'), { status });

const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}`;
const ascending20 = Array.from({ length: 20 }, (_, i) => ({ date: day(i + 1), close: 100 + i }));
const descending20 = ascending20.toReversed();

beforeEach(() => {
	api.responses = new Map<string, unknown>([
		[
			'/v1/stocks',
			[
				{
					id: '00000000-0000-0000-0000-0000000000aa',
					symbol: 'ASML',
					shares: 10,
					buyPrice: 600,
					buyDate: '2026-01-02',
					category: 'stock'
				}
			]
		],
		['/v1/market/profile/ASML', { currency: 'EUR', marketCapitalization: 3404400.15 }],
		[
			'/v1/market/details',
			{ symbol: 'ASML', company: 'ASML', latestPrice: 650.5, changePercent: -1.84 }
		],
		[
			'/v1/market/returns/ASML',
			{ threeMonth: -4.5, sixMonth: 2, yearToDate: null, oneYear: 13.914 }
		],
		[
			'/v1/market/quote/batch',
			{ quotes: [{ symbol: 'ASML', currency: 'EUR', c: 650.5, d: -12.2, dp: -1.84, t: 0 }] }
		]
	]);
});

describe('market cap', () => {
	it('reads the value as millions', () => {
		expect(marketCapText(3404400.15, 'USD', 'en')).toBe(compactMoney(3.40440015e12, 'USD', 'en'));
		expect(marketCapText(3404400.15, 'USD', 'en')).not.toMatch(/\dM$/);
	});

	it('is a dash when unknown', () => {
		expect(marketCapText(null, 'USD', 'en')).toBe('—');
	});
});

describe('newestFirst', () => {
	it('puts the newest day first, whatever order the API used', () => {
		expect(newestFirst(ascending20).slice(0, 14).at(0)?.date).toBe(ascending20.at(-1)?.date);
		expect(newestFirst(descending20)).toEqual(newestFirst(ascending20));
	});

	it('leaves the input as it was', () => {
		const bars = [...ascending20];
		newestFirst(bars);
		expect(bars).toEqual(ascending20);
	});
});

describe('stock page figures', () => {
	const bothPaths = async (symbol = 'ASML') => [
		await loadStockDetailViewModel(event, symbol, null, 'overview', '', '', false),
		await loadStockDetailQuote(event, symbol, null)
	];

	const holding = (over: Record<string, unknown>) =>
		api.responses.set('/v1/stocks', [
			{ id: '00000000-0000-0000-0000-0000000000aa', shares: 10, buyPrice: 600, ...over }
		]);

	// The fixture's profile and quote both say EUR: that is the currency of the reports.
	it('prints the price in dollars on load and on refresh, whatever the profile says', async () => {
		for (const figures of await bothPaths()) {
			expect(figures).toMatchObject({
				currentPrice: '$650.50',
				price: 650.5,
				costBasis: '$6,000.00',
				positionValue: '$6,505.00'
			});
		}
	});

	it('formats the other figures of the page', async () => {
		const vm = await loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', false);
		expect(vm.buyPrice).toBe('$600.00');
		expect(vm.marketCap).toBe(compactMoney(3.40440015e12, 'EUR', 'en'));
		expect(vm.return3M).toBe(`${MINUS}4.50%`);
		expect(vm.return6M).toBe('+2.00%');
		expect(vm.returnYTD).toBe('—');
		expect(vm).toMatchObject({ return1Y: '+13.91%', return1YClass: 'positive' });
	});

	it('gives a holding in another currency its cost in it, and no value', async () => {
		holding({ symbol: 'ASML', currency: 'EUR' });
		const [vm, quote] = await bothPaths();
		expect(vm).toMatchObject({ buyPrice: '€600.00' });
		for (const figures of [vm, quote]) {
			expect(figures).toMatchObject({
				currentPrice: '$650.50',
				costBasis: '€6,000.00',
				positionValue: '—'
			});
		}
	});

	it.each([
		['GBp', 250, '£2.50', '£25.00'],
		['GBX', 250, '£2.50', '£25.00'],
		['GBP', 2.5, '£2.50', '£25.00'],
		['ZAc', 250, money(2.5, 'ZAR', 'en'), money(25, 'ZAR', 'en')],
		['ILA', 250, money(2.5, 'ILS', 'en'), money(25, 'ILS', 'en')]
	])('reads a holding in %s in the major unit', async (currency, buyPrice, price, cost) => {
		holding({ symbol: 'ASML', currency, buyPrice });
		const [vm, quote] = await bothPaths();
		expect(vm).toMatchObject({ buyPrice: price });
		for (const figures of [vm, quote]) {
			expect(figures).toMatchObject({ costBasis: cost, positionValue: '—' });
		}
	});

	it.each([null, '', 'USD', 'usd', ' USD '])(
		'takes a holding with currency %j as dollars',
		async (currency) => {
			holding({ symbol: 'ASML', currency });
			for (const figures of await bothPaths()) {
				expect(figures).toMatchObject({ costBasis: '$6,000.00', positionValue: '$6,505.00' });
			}
		}
	);

	it('takes a share class with a dot as dollars', async () => {
		holding({ symbol: 'BRK.B' });
		api.responses.set('/v1/market/details', {
			symbol: 'BRK.B',
			company: 'Berkshire',
			latestPrice: 650.5,
			changePercent: 0
		});
		api.responses.set('/v1/market/quote/batch', {
			quotes: [{ symbol: 'BRK.B', currency: 'USD', c: 650.5, dp: 0, t: 0 }]
		});
		for (const figures of await bothPaths('BRK.B')) {
			expect(figures).toMatchObject({ currentPrice: '$650.50', positionValue: '$6,505.00' });
		}
	});

	it('refreshes without asking for the company profile', async () => {
		vi.mocked(apiJSON).mockClear();
		await loadStockDetailQuote(event, 'ASML', null);
		expect(vi.mocked(apiJSON).mock.calls.map((call) => call[2])).not.toContain(
			'/v1/market/profile/ASML'
		);
	});

	it('sends the share count with the quote, as the page prints it', async () => {
		holding({ symbol: 'ASML', shares: 10.5 });
		const [page, quote] = await bothPaths();
		expect(quote).toMatchObject({ hasPosition: true, shares: '10.50' });
		expect(page?.shares).toBe('10.50');
		expect(page?.costBasis).toBe(quote?.costBasis);
		api.responses.set('/v1/stocks', []);
		expect(await loadStockDetailQuote(event, 'ASML', null)).toMatchObject({
			hasPosition: false,
			shares: ''
		});
	});

	it.each([500, 503, 429])('is no quote when the holdings answer %i', async (status) => {
		api.responses.set('/v1/stocks', refused(status));
		expect(await loadStockDetailQuote(event, 'ASML', null)).toBeNull();
	});

	it('gives no value when the refresh gets no quote', async () => {
		api.responses.delete('/v1/market/quote/batch');
		const quote = await loadStockDetailQuote(event, 'ASML', null);
		expect(quote).toMatchObject({
			currentPrice: '—',
			costBasis: '$6,000.00',
			positionValue: '—'
		});
	});

	it('takes a price of 0 as missing, with the day change that came with it', async () => {
		// What the API answers for a symbol it does not know, and for a stock without a quote.
		api.responses.set('/v1/market/details', {
			symbol: 'ZZZZ',
			company: 'ZZZZ',
			latestPrice: 0,
			changePercent: 0
		});
		api.responses.set('/v1/market/quote/batch', {
			quotes: ['ZZZZ', 'ASML'].map((symbol) => ({ symbol, currency: 'USD', c: 0, dp: 0, t: 0 }))
		});
		for (const symbol of ['ZZZZ', 'ASML'])
			for (const figures of await bothPaths(symbol)) {
				expect(figures).toMatchObject({ currentPrice: '—', price: null });
				expect(JSON.stringify(figures)).not.toContain('0.00%');
				expect(figures?.positionValue).not.toContain('0.00');
			}
	});

	it('puts no dollar on the price or the value of a listing outside the US', async () => {
		holding({ symbol: 'ASML.AS', currency: 'USD' });
		api.responses.set('/v1/market/quote/batch', {
			quotes: [{ symbol: 'ASML.AS', currency: 'USD', c: 650.5, dp: 1, t: 0 }]
		});
		for (const figures of await bothPaths('ASML.AS')) {
			expect(figures).toMatchObject({
				currentPrice: money(650.5, null, 'en'),
				positionValue: '—'
			});
		}
	});

	it.each([
		['NVDA', 'USD', 'NASDAQ NMS - GLOBAL MARKET', 3404400, 'USD'],
		['BABA', 'CNY', 'NEW YORK STOCK EXCHANGE, INC.', 206240, 'USD'],
		['PDD', 'CNY', 'NASDAQ NMS - GLOBAL MARKET', 127166, 'USD'],
		['SPOT', 'EUR', 'NEW YORK STOCK EXCHANGE, INC.', 127546, 'USD'],
		['TSM', 'TWD', 'TAIWAN STOCK EXCHANGE', 54976610, 'TWD'],
		['ASML', 'EUR', 'NYSE EURONEXT - EURONEXT AMSTERDAM', 495816, 'EUR'],
		['NVO', 'DKK', 'OMX NORDIC EXCHANGE COPENHAGEN A/S', 1255605, 'DKK'],
		['ERIC', 'SEK', 'NASDAQ OMX NORDIC', 250000, 'SEK']
	])('prints the market cap of %s (%s, %s)', async (symbol, currency, exchange, cap, shown) => {
		api.responses.set(`/v1/market/profile/${symbol}`, {
			currency,
			exchange,
			marketCapitalization: cap
		});
		const vm = await loadStockDetailViewModel(event, symbol, null, 'overview', '', '', false);
		expect(vm.marketCap).toBe(compactMoney(cap * 1_000_000, shown, 'en'));
	});

	it('names no market cap currency when none is known', async () => {
		api.responses.set('/v1/market/profile/ASML', { marketCapitalization: 100 });
		const vm = await loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', false);
		expect(vm.marketCap).toBe(compactMoney(100_000_000, null, 'en'));
	});

	it('takes the day change from the quote, in money and percent', async () => {
		const quote = await loadStockDetailQuote(event, 'ASML', null);
		expect(quote).toMatchObject({
			dayChange: { text: `${MINUS}$12.20 (${MINUS}1.84%)`, direction: 'down' },
			positionToday: { text: `${MINUS}$122.00`, direction: 'down' }
		});
		// The page load has another source, which sends 0 for a change it does not know.
		const vm = await loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', false);
		expect(JSON.stringify(vm)).not.toContain('1.84');
	});

	it.each([
		[{ d: null, dp: -1.84 }, `${MINUS}1.84%`, null],
		[{ d: 3, dp: null }, '+$3.00', '+$30.00'],
		[{ d: null, dp: null }, undefined, null]
	])('gives the part of the day change it has: %j', async (change, dayText, today) => {
		api.responses.set('/v1/market/quote/batch', {
			quotes: [{ symbol: 'ASML', currency: 'USD', c: 650.5, ...change, t: 0 }]
		});
		const quote = await loadStockDetailQuote(event, 'ASML', null);
		expect(quote?.dayChange?.text).toBe(dayText);
		expect(quote?.positionToday?.text ?? null).toBe(today);
	});

	it('counts the gain since the purchase from the cost, on load and on refresh', async () => {
		for (const figures of await bothPaths()) {
			expect(figures?.positionGain).toEqual({ text: '+$505.00 (+8.42%)', direction: 'up' });
		}
	});

	it('knows no gain and no change of a holding bought in another currency', async () => {
		holding({ symbol: 'ASML', currency: 'EUR' });
		const [vm, quote] = await bothPaths();
		expect(vm?.positionGain).toBeNull();
		expect(quote).toMatchObject({ positionGain: null, positionToday: null });
	});

	it('gives a listing without a known currency its day change in percent only', async () => {
		api.responses.set('/v1/market/quote/batch', {
			quotes: [{ symbol: 'ASML.AS', currency: 'USD', c: 650.5, d: 6.4, dp: 1, t: 0 }]
		});
		expect((await loadStockDetailQuote(event, 'ASML.AS', null))?.dayChange?.text).toBe('+1.00%');
	});

	it('has no direction for a change that prints as zero', () => {
		expect(changeOf(0, 0, 'USD', 'en')).toEqual({ text: '$0.00 (0.00%)', direction: 'flat' });
		expect(changeOf(-0.001, null, 'USD', 'en')?.direction).toBe('flat');
		expect(changeOf(null, null, 'USD', 'en')).toBeNull();
	});

	it('gives the holding its day, its shares and its notes, and the page its logo', async () => {
		holding({ symbol: 'ASML', buyDate: '2026-01-02', notes: ' why ' });
		const logo = async (url: string) => {
			api.responses.set('/v1/market/profile/ASML', { logo: url });
			return (await loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', false)).logo;
		};
		expect(await logo('https://img.example/a.png')).toBe('https://img.example/a.png');
		expect(await logo('http://img.example/a.png')).toBe('');
		expect(await logo('javascript:alert(1)')).toBe('');
		const vm = await loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', false);
		expect(vm).toMatchObject({
			shares: '10',
			notes: 'why',
			boughtAt: { price: 600, currency: 'USD', date: '2026-01-02' }
		});
	});

	it('tells a stock without ratings from ratings that did not load', async () => {
		const error = async () =>
			(await loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', true)).consensus
				.error;
		expect(await error()).toBe('Could not load analyst consensus.');
		api.responses.set('/v1/market/grades-consensus/ASML', []);
		expect(await error()).toBe('');
	});

	it('prints compared market caps compactly', async () => {
		api.responses.set('/v1/stocks/ASML/insights', {
			peers: [{ symbol: 'AMAT', companyName: 'Applied' }]
		});
		api.responses.set('/v1/market/compare', [
			{ symbol: 'ASML', marketCap: 3.4e12 },
			{ symbol: 'AMAT' }
		]);
		const vm = await loadStockDetailViewModel(event, 'ASML', null, 'compare', '', '', true);
		expect(vm.compare.rows.find((row) => row.label === 'Market cap')?.primary).toBe('$3.4T');
	});

	it('compares over the 14 newest days, drawn oldest first', async () => {
		api.responses.set('/v1/stocks/ASML/insights', {
			peers: [{ symbol: 'AMAT', companyName: 'Applied' }]
		});
		api.responses.set('/v1/market/compare', [{ symbol: 'ASML' }, { symbol: 'AMAT' }]);
		api.responses.set('/v1/market/history', descending20);
		const vm = await loadStockDetailViewModel(event, 'ASML', null, 'compare', '', '', true);
		// Closes run 100 to 119; the last 14 days are 106 to 119.
		expect(vm.compare.chart?.values).toHaveLength(14);
		expect(vm.compare.chart?.values[0]).toBe(0);
		expect(vm.compare.chart?.values.at(-1)).toBeCloseTo((119 / 106 - 1) * 100);
	});
});

describe('names of the profile', () => {
	it.each([
		['NASDAQ NMS - GLOBAL MARKET', 'Nasdaq'],
		['NEW YORK STOCK EXCHANGE, INC.', 'NYSE'],
		['NYSE ARCA', 'NYSE Arca'],
		['NYSE MKT LLC', 'NYSE American'],
		['NYSE EURONEXT - EURONEXT AMSTERDAM', 'NYSE EURONEXT - EURONEXT AMSTERDAM'],
		['NASDAQ OMX NORDIC', 'NASDAQ OMX NORDIC'],
		['', '']
	])('calls %j %j', (raw, name) => {
		expect(exchangeName(raw)).toBe(name);
	});

	it('names a country in the language of the page, and leaves what it does not know', () => {
		expect(countryName('US', 'en')).toBe('United States');
		expect(countryName('US', 'pt-PT')).toBe('Estados Unidos');
		expect(countryName('Portugal', 'en')).toBe('Portugal');
		expect(countryName('', 'en')).toBe('');
	});
});

describe('price currency', () => {
	it.each(['NVDA', 'BRK.B', 'BRK-B', 'TSM'])('is dollars for %s', (symbol) => {
		expect(priceCurrency(symbol)).toBe('USD');
	});

	it.each(['ASML.AS', 'SAP.DE', 'VOD.L', '7203.T', 'XETR:SAP'])('is unknown for %s', (symbol) => {
		expect(priceCurrency(symbol)).toBeNull();
	});
});

describe('currency of the other figures', () => {
	const pt = { locals: { locale: 'pt-PT' } } as unknown as RequestEvent;
	const load = (symbol: string, tab: string, at = event) =>
		loadStockDetailViewModel(at, symbol, null, tab, 'AMAT', '', true);

	const priced = (symbol: string) => {
		api.responses.set('/v1/targets', [{ symbol, scenario: 'bear', targetPrice: 1234.5 }]);
		api.responses.set(`/v1/stocks/symbol/${symbol}/valuation`, {
			bearCase: { low: 100, high: 150 },
			baseCase: { low: 200, high: 250 },
			bullCase: { low: 300, high: 1350 }
		});
		api.responses.set(`/v1/market/basic-financials/${symbol}`, {
			metric: { '52WeekHigh': 212.19, '52WeekLow': 86.62 }
		});
	};
	const texts = (vm: Awaited<ReturnType<typeof load>>) => [vm.targets[0].targetPrice, vm.bullRange];

	it('prints targets and valuation in the currency of the price', async () => {
		priced('NVDA');
		expect(texts(await load('NVDA', 'overview'))).toEqual(['$1,234.50', '$300.00 - $1,350.00']);
		expect(texts(await load('NVDA', 'overview', pt))).toEqual([
			money(1234.5, 'USD', 'pt-PT'),
			`${money(300, 'USD', 'pt-PT')} - ${money(1350, 'USD', 'pt-PT')}`
		]);
	});

	it('puts no dollar on the prices of a listing outside the US, and one dash on a range', async () => {
		priced('ASML.AS');
		expect(texts(await load('ASML.AS', 'overview'))).toEqual([
			money(1234.5, null, 'en'),
			`300.00 - ${money(1350, null, 'en')}`
		]);
	});

	it("keeps the provider's year range as numbers, for a page without a series", async () => {
		priced('NVDA');
		const range = async (symbol: string) =>
			(await load(symbol, 'overview')).basicFinancials.yearRange;
		expect(await range('NVDA')).toEqual({ low: 86.62, high: 212.19, currency: 'USD' });
		priced('ASML.AS');
		expect(await range('ASML.AS')).toEqual({ low: 86.62, high: 212.19, currency: null });
		api.responses.set('/v1/market/basic-financials/NVDA', { metric: { '52WeekHigh': 212.19 } });
		expect(await range('NVDA')).toBeNull();
	});

	it('prints statements in the currency they were reported in', async () => {
		const sheet = '/v1/market/balance-sheet-statement/TSM';
		const totalAssets = async () =>
			(await load('TSM', 'financials')).statements.balanceSheet[0].value;
		api.responses.set('/v1/market/profile/TSM', { currency: 'TWD' });
		api.responses.set(sheet, [
			{ date: '2025-12-31', symbol: 'TSM', reportedCurrency: 'EUR', totalAssets: 1500 }
		]);
		api.responses.set('/v1/market/cash-flow-statement/TSM', [
			{ date: '2025-12-31', symbol: 'TSM', reportedCurrency: 'TWD', freeCashFlow: -5 }
		]);
		expect(await totalAssets()).toBe('€1,500.00');
		const { cashFlow } = (await load('TSM', 'financials')).statements;
		expect(cashFlow.find((row) => row.label === 'Free cash flow')?.value).toBe(
			money(-5, 'TWD', 'en')
		);
		expect(cashFlow.find((row) => row.label === 'CapEx')?.value).toBe('-');

		// The profile names the currency of the reports too.
		api.responses.set(sheet, [{ date: '2025-12-31', symbol: 'TSM', totalAssets: 1500 }]);
		expect(await totalAssets()).toBe(money(1500, 'TWD', 'en'));
		api.responses.delete('/v1/market/profile/TSM');
		api.responses.delete('/v1/market/cash-flow-statement/TSM');
		expect(await totalAssets()).toBe(money(1500, null, 'en'));
	});

	it('prints the DCF price in dollars only for a company that reports in dollars', async () => {
		api.responses.set('/v1/market/compare', [
			{ symbol: 'TSM', currentPrice: 336.99, dcfBasePrice: 1800 },
			{ symbol: 'AMAT', currentPrice: 210.5, dcfBasePrice: 190 }
		]);
		const dcf = async (symbol = 'TSM', peer = 'AMAT') =>
			(
				await loadStockDetailViewModel(event, symbol, null, 'compare', peer, '', true)
			).compare.rows.find((r) => r.label === 'DCF base');
		const unsigned = { primary: money(1800, null, 'en'), peer: money(190, null, 'en') };
		// No profile, no sign.
		expect(await dcf()).toMatchObject(unsigned);
		api.responses.set('/v1/market/profile/TSM', { currency: 'TWD' });
		api.responses.set('/v1/market/profile/AMAT', { currency: 'USD' });
		expect(await dcf()).toMatchObject({ ...unsigned, peer: '$190.00' });
		expect(await dcf('AMAT', 'TSM')).toMatchObject({ primary: '$190.00', peer: unsigned.primary });
		api.responses.set('/v1/market/profile/AMAT', refused(503));
		expect(await dcf()).toMatchObject(unsigned);
	});

	// A US listing of a company that reports in dollars, one that reports in Taiwan
	// dollars, one without a profile, and a listing in another currency.
	const LISTINGS = [
		['NVDA', 'USD', { price: 'USD', reports: 'USD', worked: 'USD' }],
		['TSM', 'TWD', { price: 'USD', reports: 'TWD', worked: null }],
		['AMD', undefined, { price: 'USD', reports: null, worked: null }],
		['ASML.AS', 'EUR', { price: null, reports: 'EUR', worked: null }]
	] as const;
	const profile = (symbol: string, currency: string | undefined) => {
		if (currency) api.responses.set(`/v1/market/profile/${symbol}`, { currency });
	};

	it.each(LISTINGS)('gives each figure of the analysis of %s its own (%s)', async (...listing) => {
		const [symbol, reportsIn, { price, reports, worked }] = listing;
		profile(symbol, reportsIn);
		api.responses.set(`/v1/market/basic-financials/${symbol}`, {
			metric: { '52WeekHigh': 212.19, '52WeekLow': 86.62, beta: 1.7 }
		});
		api.responses.set(`/v1/market/analysis/${symbol}`, {
			symbol,
			currentPrice: 100,
			marketCap: 3e11,
			sharesOutstanding: 5.19e9,
			netDebt: -2e9,
			dcfBearPrice: 80,
			dcfBasePrice: 120,
			dcfBullPrice: 160
		});
		api.responses.set(`/v1/market/ratios-ttm/${symbol}`, [
			{ enterpriseValueTTM: 4e11, revenuePerShareTTM: 12.5 }
		]);
		api.responses.set(`/v1/market/analyst-estimates/${symbol}`, [
			{ date: '2027-12-31', revenueAvg: 9e10, ebitdaAvg: 5e10, netIncomeAvg: 4e10, epsAvg: 7.5 }
		]);
		for (const at of [event, pt]) {
			const { locale } = at.locals;
			const { sections, estimates, dcfBand } = (await load(symbol, 'valuation', at)).analysis;
			const metrics = sections.flatMap((section) => section.metrics);
			const value = (label: string) => metrics.find((metric) => metric.label === label)?.value;
			expect(value('Current price')).toBe(money(100, price, locale));
			expect(value('Market cap')).toBe(compactMoney(3e11, price, locale));
			expect(value('Shares outstanding')).toBe(shareCountText(5190, locale));
			expect(value('Net debt')).toBe(compactMoney(-2e9, reports, locale));
			expect(value('DCF base')).toBe(money(120, worked, locale));
			expect(value('Enterprise value (TTM)')).toBe(compactMoney(4e11, worked, locale));
			expect(value('Revenue / share (TTM)')).toBe(money(12.5, reports, locale));
			expect(estimates).toMatchObject([
				{
					revenue: compactMoney(9e10, reports, locale),
					ebitda: compactMoney(5e10, reports, locale),
					netIncome: compactMoney(4e10, reports, locale)
				}
			]);
			// Two currencies have no place on one line.
			expect(dcfBand.hasData).toBe(worked !== null);
			expect(dcfBand.baseLabel).toBe(worked ? money(120, worked, locale) : '');
			// The header has the 52-week range.
			expect(metrics.map((metric) => metric.label).join(' ')).not.toContain('52W');
			expect(value('Beta')).toBeTruthy();
		}
	});

	it.each(LISTINGS)('projects %s in dollars only when it reports in them', async (...listing) => {
		const [symbol, reportsIn, { worked }] = listing;
		const year = { year: 2027, revenueGrowth: 0.1, sharePriceLow: 90, sharePriceHigh: 1110 };
		api.responses.set(`/v1/stocks/${symbol}/insights`, {
			projectionScenarios: [{ kind: 'base', years: [{ ...year, revenue: 5e9, eps: 4 }] }]
		});
		const forecast = await loadForecast(event, symbol, Promise.resolve(reportsIn ?? ''));
		expect(forecast.currency).toBe(worked);
		expect(forecast.scenarios[0].years).toMatchObject([
			{
				revenue: compactMoney(5e9, worked, 'en'),
				eps: money(4, worked, 'en'),
				priceRange: worked ? '$90.00 - $1,110.00' : `90.00 - ${money(1110, null, 'en')}`
			}
		]);
	});

	it.each(LISTINGS)(
		'prints the earnings of %s in the currency of its reports',
		async (...listing) => {
			const [symbol, reportsIn, { reports }] = listing;
			profile(symbol, reportsIn);
			api.responses.set(`/v1/market/earnings/${symbol}`, [
				{ date: '2026-10-15', revenueActual: 9.9e11, hasTranscript: false }
			]);
			const income = `/v1/market/income-statement/${symbol}`;
			const quarter = { date: '2026-09-30', revenue: 9.9e11, eps: 17.44 };
			api.responses.set(income, [quarter]);
			const { earnings, earningsVisualizer } = await load(symbol, 'earnings');
			expect(earnings.events[0]).toMatchObject({
				revenueActual: compactMoney(9.9e11, reports, 'en'),
				revenueEstimated: '-'
			});
			expect(earningsVisualizer?.eps).toBe(money(17.44, reports, 'en'));
			expect(earningsVisualizer?.revenue.value).toBe(compactMoney(9.9e11, reports, 'en'));
			// A statement that names its currency knows better.
			api.responses.set(income, [{ ...quarter, reportedCurrency: 'GBP' }]);
			expect((await load(symbol, 'earnings')).earningsVisualizer?.eps).toBe('£17.44');
		}
	);

	describe('without a profile', () => {
		const SHEET = '/v1/market/balance-sheet-statement/NVDA';
		const reportsIn = (reportedCurrency: string | undefined, symbol = 'NVDA') =>
			api.responses.set(`/v1/market/balance-sheet-statement/${symbol}`, [
				{ date: '2026-01-25', symbol, reportedCurrency, totalAssets: 1500 }
			]);
		beforeEach(() => api.responses.set('/v1/market/profile/NVDA', refused(503)));

		it.each([
			['USD', 'USD', 'USD'],
			['TWD', 'TWD', null],
			[undefined, null, null]
		])(
			'takes the currency of the analysis from a statement (%s)',
			async (said, reports, worked) => {
				reportsIn(said);
				api.responses.set('/v1/market/analysis/NVDA', {
					symbol: 'NVDA',
					currentPrice: 100,
					netDebt: -2e9,
					dcfBearPrice: 80,
					dcfBasePrice: 120,
					dcfBullPrice: 160
				});
				const vm = await load('NVDA', 'valuation');
				const metrics = vm.analysis.sections.flatMap((section) => section.metrics);
				const value = (label: string) => metrics.find((metric) => metric.label === label)?.value;
				expect(value('Net debt')).toBe(compactMoney(-2e9, reports, 'en'));
				expect(value('DCF base')).toBe(money(120, worked, 'en'));
				expect(vm.analysis.dcfBand.hasData).toBe(worked !== null);
				// The forecast is told from here.
				expect(vm.currency).toBe(reports ?? '');
			}
		);

		it('takes none from a statement that did not load', async () => {
			api.responses.set(SHEET, refused(503));
			expect((await load('NVDA', 'valuation')).currency).toBe('');
		});

		it('does the same for each compared stock', async () => {
			api.responses.set('/v1/market/profile/AMD', refused(503));
			api.responses.set('/v1/market/compare', [
				{ symbol: 'NVDA', dcfBasePrice: 190 },
				{ symbol: 'AMD', dcfBasePrice: 90 }
			]);
			reportsIn('USD');
			reportsIn('TWD', 'AMD');
			const { rows } = (
				await loadStockDetailViewModel(event, 'NVDA', null, 'compare', 'AMD', '', true)
			).compare;
			expect(rows.find((r) => r.label === 'DCF base')).toMatchObject({
				primary: '$190.00',
				peer: money(90, null, 'en')
			});
		});

		it('compares no fair value when there is none', async () => {
			api.responses.set('/v1/market/compare', [
				{ symbol: 'NVDA', currentPrice: 135 },
				{ symbol: 'AMD', currentPrice: 120 }
			]);
			const { rows } = (
				await loadStockDetailViewModel(event, 'NVDA', null, 'compare', 'AMD', '', true)
			).compare;
			expect(rows.some((r) => r.label === 'Price')).toBe(true);
			expect(rows.some((r) => r.label === 'DCF base')).toBe(false);
		});

		it('takes that of the earnings from the income statement', async () => {
			api.responses.set('/v1/market/earnings/NVDA', [
				{ date: '2026-10-15', revenueActual: 9.9e11, hasTranscript: false }
			]);
			const income = '/v1/market/income-statement/NVDA';
			const quarter = { date: '2026-09-30', revenue: 9.9e11 };
			const revenue = async () => (await load('NVDA', 'earnings')).earnings.events[0].revenueActual;
			api.responses.set(income, [{ ...quarter, reportedCurrency: 'TWD' }]);
			expect(await revenue()).toBe(compactMoney(9.9e11, 'TWD', 'en'));
			api.responses.set(income, [quarter]);
			expect(await revenue()).toBe(compactMoney(9.9e11, null, 'en'));
		});

		it('takes that of a statement without one from another', async () => {
			api.responses.set(SHEET, [{ date: '2026-01-25', symbol: 'NVDA', totalAssets: 1500 }]);
			api.responses.set('/v1/market/cash-flow-statement/NVDA', [
				{ date: '2026-01-25', symbol: 'NVDA', reportedCurrency: 'USD', freeCashFlow: 5 }
			]);
			const { statements } = await load('NVDA', 'financials');
			expect(statements.balanceSheet[0].value).toBe('$1,500.00');
		});
	});

	it('gives each compared stock its own currency', async () => {
		api.responses.set('/v1/market/profile/AMAT', { currency: 'USD' });
		api.responses.set('/v1/market/compare', [
			{ symbol: 'ASML.AS', currentPrice: 700, marketCap: 3e11, dcfBasePrice: 800 },
			{ symbol: 'AMAT', currentPrice: 210.5, marketCap: 1.7e11, dcfBasePrice: 190 }
		]);
		const { rows } = (await load('ASML.AS', 'compare')).compare;
		const row = (label: string) => rows.find((r) => r.label === label);
		expect(row('Price')).toMatchObject({ primary: money(700, null, 'en'), peer: '$210.50' });
		expect(row('Market cap')).toMatchObject({
			primary: compactMoney(3e11, null, 'en'),
			peer: '$170B'
		});
		expect(row('DCF base')).toMatchObject({ primary: money(800, null, 'en'), peer: '$190.00' });
	});

	it('keeps the buy price as a number, in the major unit of its currency', async () => {
		const bought = async (over: Record<string, unknown>) => {
			api.responses.set('/v1/stocks', [
				{ id: 'AA', symbol: 'ASML', shares: 10, buyPrice: 250.123456, ...over }
			]);
			return (await load('ASML', 'overview')).boughtAt;
		};
		expect(await bought({})).toMatchObject({ price: 250.123456, currency: 'USD' });
		expect(await bought({ currency: 'GBp' })).toMatchObject({
			price: 2.50123456,
			currency: 'GBP'
		});
		expect((await load('NVDA', 'overview')).boughtAt).toBeNull();
	});
});

describe('which holding the page shows', () => {
	const P2 = '22222222-2222-4222-8222-2222222222aa';
	const main = {
		id: '00000000-0000-0000-0000-0000000000aa',
		symbol: 'ASML',
		shares: 10,
		buyPrice: 600
	};
	const second = { ...main, id: '00000000-0000-0000-0000-0000000000BB', shares: 3, buyPrice: 500 };
	const at = (portfolio: string | null, tab = '') =>
		({
			...event,
			params: { symbol: 'asml' },
			url: new URL(
				`http://x/portfolio/asml${tab && '/' + tab}` +
					(portfolio === null ? '' : `?portfolio=${portfolio}`)
			)
		}) as unknown as RequestEvent;
	const open = async (portfolio: string | null, tab = '') =>
		(await loadStockPage(at(portfolio, tab), tab, { isPro: false, billingUnknown: false })).vm;
	/** What the page's poll gets: the figures, or null when they are refused. */
	const poll = async (portfolio: string | null) => {
		try {
			const res = await pollRoute(at(portfolio) as unknown as Parameters<typeof pollRoute>[0]);
			return await res.json<QuoteVM>();
		} catch (err) {
			expect(err).toMatchObject({ status: 404 });
			return null;
		}
	};

	it.each(['', 'news'])('reads the portfolio in the address (tab “%s”)', async (tab) => {
		api.responses.set('/v1/stocks', []);
		api.responses.set(`/v1/stocks?${P2}`, [second]);
		for (const id of [P2, P2.toUpperCase()])
			expect(await open(id, tab)).toMatchObject({
				portfolio: P2,
				hasPosition: true,
				holdingUnknown: false,
				positionID: second.id.toLowerCase(),
				shares: '3',
				costBasis: '$1,500.00'
			});
		expect(await open(null, tab)).toMatchObject({ portfolio: '', hasPosition: false });
	});

	it('keeps two holdings of one stock apart, on the page and in the poll', async () => {
		api.responses.set('/v1/stocks', [main]);
		api.responses.set(`/v1/stocks?${P2}`, [second]);
		const mine = { shares: '3', costBasis: '$1,500.00', positionValue: '$1,951.50' };
		const usual = { shares: '10', costBasis: '$6,000.00', positionValue: '$6,505.00' };
		expect(await open(P2)).toMatchObject({ ...mine, positionID: second.id.toLowerCase() });
		expect(await poll(P2.toUpperCase())).toMatchObject(mine);
		// Blank and malformed name no portfolio: the default one, as on Holdings.
		for (const none of [null, '', 'p2']) {
			expect(await open(none)).toMatchObject({ ...usual, portfolio: '', positionID: main.id });
			expect(await poll(none)).toMatchObject(usual);
		}
	});

	it('shows no holding for a portfolio that is not yours', async () => {
		api.responses.set('/v1/stocks', [main]);
		api.responses.set(`/v1/stocks?${P2}`, refused(404));
		expect(await open(P2)).toMatchObject({
			hasLoadError: false,
			hasPosition: false,
			holdingUnknown: true,
			positionID: ''
		});
		expect(await poll(P2)).toBeNull();
	});

	it('finds a holding past the first part, and asks for no more than it needs', async () => {
		const other = { ...main, symbol: 'OTHER' };
		api.responses.set('/v1/stocks', [other]);
		api.responses.set('/v1/stocks>', 'two');
		api.responses.set('/v1/stocks@two', [main]);
		api.responses.set('/v1/stocks@two>', 'three');
		expect(await open(null)).toMatchObject({ hasPosition: true, shares: '10' });
		expect(await poll(null)).toMatchObject({ hasPosition: true, shares: '10' });

		api.responses.set('/v1/stocks@two', refused(503));
		expect(await open(null)).toMatchObject({ hasPosition: false, holdingUnknown: true });
		expect(await poll(null)).toBeNull();

		api.responses.set('/v1/stocks@two', [other]);
		api.responses.delete('/v1/stocks@two>');
		expect(await open(null)).toMatchObject({ hasPosition: false, holdingUnknown: false });
	});

	it('stops when a part names the one before it again, and then does not know', async () => {
		const usual = vi.mocked(apiFetch).getMockImplementation()!;
		let parts = 0;
		vi.mocked(apiFetch).mockImplementation((...args) =>
			++parts > 5 ? Promise.reject(new Error('no end')) : usual(...args)
		);
		try {
			api.responses.set('/v1/stocks', [{ ...main, symbol: 'OTHER' }]);
			api.responses.set('/v1/stocks>', 'two');
			api.responses.set('/v1/stocks@two', []);
			api.responses.set('/v1/stocks@two>', 'two');
			expect(await open(null)).toMatchObject({
				hasLoadError: false,
				hasPosition: false,
				holdingUnknown: true
			});
			expect(parts).toBe(2);
		} finally {
			vi.mocked(apiFetch).mockImplementation(usual);
		}
	});

	it.each([500, 503, 429])('does not know the holding when the API answers %i', async (status) => {
		api.responses.set('/v1/stocks', refused(status));
		expect(await open(null)).toMatchObject({
			hasLoadError: false,
			hasPosition: false,
			holdingUnknown: true,
			currentPrice: '$650.50'
		});
	});

	it('keeps what it does without a session and without a connection', async () => {
		api.responses.set('/v1/stocks', refused(401));
		expect(await open(null)).toMatchObject({ hasLoadError: false, holdingUnknown: false });
		api.responses.set('/v1/stocks', new TypeError('offline'));
		expect((await open(null)).hasLoadError).toBe(true);
	});
});

describe('the category beside the notes', () => {
	it.each([
		['stock', 'Stock'],
		['etf', 'ETF'],
		['mutual_fund', 'Mutual fund'],
		['private_equity', 'Private equity']
	])('has the name the edit form gives it (%s)', async (category, name) => {
		api.responses.set('/v1/stocks', [
			{
				id: '00000000-0000-0000-0000-0000000000aa',
				symbol: 'ASML',
				shares: 1,
				buyPrice: 1,
				category
			}
		]);
		const vm = await loadStockDetailViewModel(event, 'ASML', null, '', '', '', false);
		expect(vm.category).toBe(name);
	});
});

describe('what the page asks for', () => {
	const paths = () => vi.mocked(apiJSON).mock.calls.map((call) => call[2]);
	const proOnly = ['/v1/market/grades-consensus/ASML', '/v1/market/basic-financials/ASML'];

	it('asks for consensus and ratios for Pro only', async () => {
		vi.mocked(apiJSON).mockClear();
		const vm = await loadStockDetailViewModel(event, 'ASML', null, '', '', '', false);
		for (const path of proOnly) expect(paths()).not.toContain(path);
		expect(vm.consensus.hasData || vm.basicFinancials.hasData).toBe(false);
		await loadStockDetailViewModel(event, 'ASML', null, '', '', '', true);
		expect(paths()).toEqual(expect.arrayContaining(proOnly));
	});

	it('lets the API decide while the plan is unknown', async () => {
		const [consensus, ratios] = proOnly;
		const page = async () => {
			const at = { ...event, params: { symbol: 'ASML' }, url: new URL('http://x/') };
			return (
				await loadStockPage(at, '', {
					isPro: false,
					billingUnknown: true
				})
			).vm;
		};
		api.responses.set(consensus, [{ strongBuy: 1, buy: 1, hold: 0, sell: 0, strongSell: 0 }]);
		api.responses.set(ratios, { metric: { peTTM: 28.5 } });
		const paying = await page();
		expect(paying).toMatchObject({ isPro: false, billingUnknown: true });
		expect(paying.consensus.hasData).toBe(true);
		expect(paying.basicFinancials.metrics).toEqual([{ label: 'P/E ratio', value: '28.50' }]);

		for (const path of proOnly) api.responses.set(path, refused(403));
		const free = await page();
		expect(free.billingUnknown).toBe(true);
		expect(free.consensus.hasData || free.basicFinancials.hasData).toBe(false);
	});

	const chart = '/v1/market/price-chart/ASML';
	const closes = [
		{ date: '2026-12-30', close: 136.6699981689453, volume: 5 },
		{ date: '2026-12-29', close: 0, volume: 5 },
		{ date: '2026-12-28T00:00:00Z', close: 135, volume: null }
	];

	it('reads the price series oldest first, with the closes as they are', async () => {
		vi.mocked(apiJSON).mockClear();
		api.responses.set(chart, { symbol: 'ASML', currency: 'USD', points: closes });
		expect(await loadPriceSeries(event, 'ASML')).toEqual({
			currency: 'USD',
			points: [
				{ date: '2026-12-28', close: 135 },
				{ date: '2026-12-30', close: 136.6699981689453 }
			]
		});
		expect(vi.mocked(apiJSON).mock.calls[0][4]).toMatchObject({ query: { range: '5Y' } });
	});

	it('gives up on a series that takes too long', async () => {
		const clock = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(clock.signal);
		vi.spyOn(console, 'warn').mockImplementationOnce(() => undefined);
		vi.mocked(apiJSON).mockImplementationOnce(
			(_event, _method, _path, _input, opts) =>
				new Promise((_resolve, reject) => {
					opts?.signal?.addEventListener('abort', () => reject(new Error('timed out')));
				})
		);
		const series = loadPriceSeries(event, 'ASML');
		clock.abort();
		expect(await series).toBeNull();
		expect(timeout).toHaveBeenCalledWith(10_000);
		timeout.mockRestore();
	});

	it('keeps the currency of the series, but not a dollar the server only assumed', async () => {
		const currency = async (symbol: string, code: string | undefined) => {
			api.responses.set(`/v1/market/price-chart/${symbol}`, { currency: code, points: closes });
			return (await loadPriceSeries(event, symbol))?.currency;
		};
		expect(await currency('ASML.AS', 'EUR')).toBe('EUR');
		expect(await currency('ASML.AS', 'USD')).toBeNull();
		expect(await currency('ASML', undefined)).toBeNull();
	});

	it('has no series without closes or when the request fails', async () => {
		expect(await loadPriceSeries(event, 'ASML')).toBeNull();
		api.responses.set(chart, { symbol: 'ASML', currency: 'USD', points: [] });
		expect(await loadPriceSeries(event, 'ASML')).toBeNull();
		vi.mocked(apiJSON).mockRejectedValueOnce(new Error('503'));
		vi.spyOn(console, 'warn').mockImplementationOnce(() => undefined);
		expect(await loadPriceSeries(event, 'ASML')).toBeNull();
	});

	it('streams the series with Overview, once, and never reads the range', async () => {
		const asked: string[] = [];
		const searchParams = {
			get: (name: string) => {
				asked.push(name);
				return null;
			}
		};
		const url = new Proxy(
			{ searchParams },
			{
				get: (target, key) => {
					if (key !== 'searchParams') throw new Error(`the loader reads url.${String(key)}`);
					return target.searchParams;
				}
			}
		);
		const at = { ...event, params: { symbol: 'asml' }, url } as unknown as RequestEvent;
		api.responses.set(chart, { symbol: 'ASML', currency: 'USD', points: closes });
		vi.mocked(apiJSON).mockClear();
		const free = { isPro: false, billingUnknown: false };
		const page = await loadStockPage(at, '', free);
		expect(page.today).toBe(new Date().toISOString().slice(0, 10));
		expect(page.series).toBeInstanceOf(Promise);
		expect((await page.series)?.points).toHaveLength(2);
		expect(asked).not.toContain('range');
		expect(paths().filter((path) => path === chart)).toHaveLength(1);

		vi.mocked(apiJSON).mockClear();
		expect((await loadStockPage(at, 'news', free)).series).toBeNull();
		expect(paths()).not.toContain(chart);
	});
});

describe('the address the page shares', () => {
	const share = async (symbol: string) => {
		const url = new URL('http://x/portfolio/' + symbol);
		const at = { ...event, params: { symbol }, url } as unknown as RequestEvent;
		return (await loadStockPage(at, 'news', { isPro: false, billingUnknown: false })).shareURL;
	};

	afterEach(() => {
		site.publicAPIToken = '';
	});

	it('is the public page, for a stock that has one', async () => {
		site.publicAPIToken = 'test';
		expect(await share('nvda')).toBe('https://site.example/s/NVDA');
		expect(await share('ASML.AS')).toBe('');
	});

	it('is empty while the public pages are off', async () => {
		expect(await share('NVDA')).toBe('');
	});
});

describe('this year at the turn of the year', () => {
	afterEach(() => vi.useRealTimers());

	const on = async (now: string, asOf?: string) => {
		vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
		api.responses.set('/v1/market/returns/ASML', { yearToDate: -27.6, oneYear: -27.6, asOf });
		return loadStockDetailViewModel(event, 'ASML', null, 'overview', '', '', false);
	};
	const shown = { returnYTD: `${MINUS}27.60%`, returnYTDClass: 'negative' };

	it.each([
		'2027-01-01T00:00:00Z',
		'2027-01-02T12:00:00Z',
		'2027-01-03T12:00:00Z',
		'2027-01-04T23:59:59Z'
	])('is unknown on %s while the closes end in the old year', async (now) => {
		expect(await on(now, '2026-12-31')).toMatchObject({
			returnYTD: '—',
			returnYTDClass: '',
			// The other returns run over New Year.
			return1Y: `${MINUS}27.60%`
		});
	});

	it('is back with the first close of the new year', async () => {
		expect(await on('2027-01-04T23:00:00Z', '2027-01-04')).toMatchObject(shown);
		expect(await on('2026-12-31T23:59:59Z', '2026-12-31')).toMatchObject(shown);
	});

	it('stays when the API does not say as of when', async () => {
		expect(await on('2027-01-02T12:00:00Z')).toMatchObject(shown);
	});
});
