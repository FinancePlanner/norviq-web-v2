import type { RequestEvent } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiJSON } from '#lib/server/api.js';
import { compactMoney, money } from '#lib/money.js';
import {
	emptyDetailViewModel,
	loadPriceSeries,
	loadStockDetailViewModel
} from './detail.server.js';
import { marketCapText, newestFirst, priceCurrency } from './figures.js';
import { loadStockDetailQuote } from './fragments.server.js';
import { loadStockPage } from './page.server.js';
import HeroCard from './tabs/HeroCard.svelte';

const api = vi.hoisted(() => ({ responses: new Map<string, unknown>() }));

vi.mock('#lib/server/api.js', () => ({
	apiJSON: vi.fn<(event: unknown, method: string, path: string) => Promise<unknown>>(
		(_event, _method, path) => Promise.resolve(api.responses.get(path))
	),
	apiFetch: vi.fn<() => void>(),
	isAPIError: () => false
}));

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
// The hero renders from the page's values; the poll is not under test here.
vi.mock('@tanstack/svelte-query', () => ({ createQuery: () => ({ data: undefined }) }));

const MINUS = '−';

const event = { locals: { locale: 'en' } } as unknown as RequestEvent;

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
			{ quotes: [{ symbol: 'ASML', currency: 'EUR', c: 650.5, dp: -1.84, t: 0 }] }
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
		await loadStockDetailViewModel(event, symbol, 'overview', '', '', false),
		await loadStockDetailQuote(event, symbol)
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
				changePercent: `${MINUS}1.84%`,
				changeClass: 'negative',
				costBasis: '$6,000.00',
				positionValue: '$6,505.00'
			});
		}
	});

	it('formats the other figures of the page', async () => {
		const vm = await loadStockDetailViewModel(event, 'ASML', 'overview', '', '', false);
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
				positionValue: 'Pending'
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
			expect(figures).toMatchObject({ costBasis: cost, positionValue: 'Pending' });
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

	it('draws the price history and the projected prices in dollars', async () => {
		api.responses.set('/v1/market/history', descending20);
		api.responses.set('/v1/stocks/ASML/insights', {
			projectionScenarios: [
				{
					kind: 'base',
					years: [
						{
							year: 2027,
							revenue: 1,
							revenueGrowth: 0,
							eps: 1,
							sharePriceLow: 1,
							sharePriceHigh: 2
						}
					]
				}
			]
		});
		const chart = await loadStockDetailViewModel(event, 'ASML', 'chart', '', '', true);
		expect(chart.chart.currency).toBe('USD');
		const forecast = await loadStockDetailViewModel(event, 'ASML', 'forecast', '', '', true);
		expect(forecast.forecast.currency).toBe('USD');
		// The profile card still names the company's own.
		expect(forecast.currency).toBe('EUR');
	});

	it('refreshes without asking for the company profile', async () => {
		vi.mocked(apiJSON).mockClear();
		await loadStockDetailQuote(event, 'ASML');
		expect(vi.mocked(apiJSON).mock.calls.map((call) => call[2])).not.toContain(
			'/v1/market/profile/ASML'
		);
	});

	it('gives no value when the refresh gets no quote', async () => {
		api.responses.delete('/v1/market/quote/batch');
		const quote = await loadStockDetailQuote(event, 'ASML');
		expect(quote).toMatchObject({
			currentPrice: 'Pending',
			costBasis: '$6,000.00',
			positionValue: 'Pending'
		});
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
		const vm = await loadStockDetailViewModel(event, symbol, 'overview', '', '', false);
		expect(vm.marketCap).toBe(compactMoney(cap * 1_000_000, shown, 'en'));
	});

	it('names no market cap currency when none is known', async () => {
		api.responses.set('/v1/market/profile/ASML', { marketCapitalization: 100 });
		const vm = await loadStockDetailViewModel(event, 'ASML', 'overview', '', '', false);
		expect(vm.marketCap).toBe(compactMoney(100_000_000, null, 'en'));
	});

	it('shows a dash for a day change it does not have', async () => {
		api.responses.delete('/v1/market/details');
		api.responses.delete('/v1/market/quote/batch');
		for (const figures of await bothPaths()) expect(figures?.changePercent).toBe('—');
	});

	it('leaves an unchanged day uncoloured', () => {
		const vm = { ...emptyDetailViewModel('ASML', ''), changePercent: '0.00%' };
		const dayChange = (changeClass: string) =>
			/aria-label="Day change[\s\S]*?<span class="(command-metric-value[^"]*)"/.exec(
				render(HeroCard, { props: { vm: { ...vm, changeClass } } }).body
			)?.[1];
		expect(dayChange('neutral')).not.toMatch(/is-(positive|negative)/);
		expect(dayChange('positive')).toContain('is-positive');
		expect(dayChange('negative')).toContain('is-negative');
	});

	it('prints compared market caps compactly', async () => {
		api.responses.set('/v1/stocks/ASML/insights', {
			peers: [{ symbol: 'AMAT', companyName: 'Applied' }]
		});
		api.responses.set('/v1/market/compare', [
			{ symbol: 'ASML', marketCap: 3.4e12 },
			{ symbol: 'AMAT' }
		]);
		const vm = await loadStockDetailViewModel(event, 'ASML', 'compare', '', '', true);
		expect(vm.compare.rows.find((row) => row.label === 'Market cap')?.primary).toBe('$3.4T');
	});

	it('compares over the 14 newest days, drawn oldest first', async () => {
		api.responses.set('/v1/stocks/ASML/insights', {
			peers: [{ symbol: 'AMAT', companyName: 'Applied' }]
		});
		api.responses.set('/v1/market/compare', [{ symbol: 'ASML' }, { symbol: 'AMAT' }]);
		api.responses.set('/v1/market/history', descending20);
		const vm = await loadStockDetailViewModel(event, 'ASML', 'compare', '', '', true);
		// Closes run 100 to 119; the last 14 days are 106 to 119.
		expect(vm.compare.chart?.values).toHaveLength(14);
		expect(vm.compare.chart?.values[0]).toBe(0);
		expect(vm.compare.chart?.values.at(-1)).toBeCloseTo((119 / 106 - 1) * 100);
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
		loadStockDetailViewModel(at, symbol, tab, 'AMAT', '', true);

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
	const texts = (vm: Awaited<ReturnType<typeof load>>) => [
		vm.targets[0].targetPrice,
		vm.bullRange,
		...vm.basicFinancials.metrics.map((row) => row.value)
	];

	it('prints targets, valuation and the 52-week range in the currency of the price', async () => {
		priced('NVDA');
		expect(texts(await load('NVDA', 'overview'))).toEqual([
			'$1,234.50',
			'$300.00 - $1,350.00',
			'$212.19',
			'$86.62'
		]);
		expect(texts(await load('NVDA', 'overview', pt))).toEqual([
			money(1234.5, 'USD', 'pt-PT'),
			`${money(300, 'USD', 'pt-PT')} - ${money(1350, 'USD', 'pt-PT')}`,
			money(212.19, 'USD', 'pt-PT'),
			money(86.62, 'USD', 'pt-PT')
		]);
	});

	it('puts no dollar on the prices of a listing outside the US', async () => {
		priced('ASML.AS');
		for (const text of texts(await load('ASML.AS', 'overview'))) {
			expect(text).not.toContain('$');
			expect(text).toContain('—');
		}
	});

	it('prints statements in the currency they were reported in', async () => {
		const sheet = '/v1/market/balance-sheet-statement/TSM';
		const totalAssets = async () =>
			(await load('TSM', 'statements')).statements.balanceSheet[0].value;
		api.responses.set('/v1/market/profile/TSM', { currency: 'TWD' });
		api.responses.set(sheet, [
			{ date: '2025-12-31', symbol: 'TSM', reportedCurrency: 'EUR', totalAssets: 1500 }
		]);
		api.responses.set('/v1/market/cash-flow-statement/TSM', [
			{ date: '2025-12-31', symbol: 'TSM', reportedCurrency: 'TWD', freeCashFlow: -5 }
		]);
		expect(await totalAssets()).toBe('€1,500.00');
		const { cashFlow } = (await load('TSM', 'statements')).statements;
		expect(cashFlow.find((row) => row.label === 'Free cash flow')?.value).toBe(
			money(-5, 'TWD', 'en')
		);
		expect(cashFlow.find((row) => row.label === 'CapEx')?.value).toBe('-');

		// The profile names the currency of the reports too.
		api.responses.set(sheet, [{ date: '2025-12-31', symbol: 'TSM', totalAssets: 1500 }]);
		expect(await totalAssets()).toBe(money(1500, 'TWD', 'en'));
		api.responses.delete('/v1/market/profile/TSM');
		expect(await totalAssets()).toBe(money(1500, null, 'en'));
	});

	it('gives each compared stock its own currency', async () => {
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
		expect(await bought({})).toEqual({ price: 250.123456, currency: 'USD' });
		expect(await bought({ currency: 'GBp' })).toEqual({ price: 2.50123456, currency: 'GBP' });
		expect((await load('NVDA', 'overview')).boughtAt).toBeNull();
	});
});

describe('what the page asks for', () => {
	const paths = () => vi.mocked(apiJSON).mock.calls.map((call) => call[2]);
	const proOnly = ['/v1/market/grades-consensus/ASML', '/v1/market/basic-financials/ASML'];

	it('asks for consensus and ratios for Pro only', async () => {
		vi.mocked(apiJSON).mockClear();
		const vm = await loadStockDetailViewModel(event, 'ASML', '', '', '', false);
		for (const path of proOnly) expect(paths()).not.toContain(path);
		expect(vm.consensus.hasData || vm.basicFinancials.hasData).toBe(false);
		await loadStockDetailViewModel(event, 'ASML', '', '', '', true);
		expect(paths()).toEqual(expect.arrayContaining(proOnly));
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
		expect(vi.mocked(apiJSON).mock.calls[0][4]).toEqual({ query: { range: '5Y' } });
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
		const page = await loadStockPage(at, '', false);
		expect(page.series).toBeInstanceOf(Promise);
		expect((await page.series)?.points).toHaveLength(2);
		expect(asked).not.toContain('range');
		expect(paths().filter((path) => path === chart)).toHaveLength(1);

		vi.mocked(apiJSON).mockClear();
		expect((await loadStockPage(at, 'news', false)).series).toBeNull();
		expect(paths()).not.toContain(chart);
	});
});
