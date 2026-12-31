import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { civilDateLabel } from '#lib/as-of.js';
import { apiFetch, apiJSON } from '#lib/server/api.js';
import { translator } from '#lib/i18n/index.js';
import { buildOnePageRows, loadHoldingsPoll, loadHoldingsViewModel } from './holdings.server.js';

const api = vi.hoisted(() => ({ responses: new Map<string, unknown>() }));

vi.mock('#lib/server/api.js', () => ({
	apiJSON: vi.fn<
		(
			event: unknown,
			method: string,
			path: string,
			body?: unknown,
			options?: { query?: { portfolioListId?: string } }
		) => Promise<unknown>
	>((_event, _method, path, _body, options) => {
		// A response can be one per portfolio: keyed "path?id".
		const scoped = `${path}?${options?.query?.portfolioListId ?? ''}`;
		const key = api.responses.has(scoped) ? scoped : path;
		if (!api.responses.has(key)) return Promise.reject(new Error(path));
		const answer = api.responses.get(key);
		// A function answers by the symbols asked for.
		if (typeof answer !== 'function') return Promise.resolve(answer);
		const symbols = String((options?.query as { symbols?: string } | undefined)?.symbols).split(
			','
		);
		return new Promise((resolve) => {
			resolve((answer as (s: string[]) => unknown)(symbols));
		});
	}),
	// The holdings come in parts: "/v1/stocks" answers the first, and
	// "/v1/stocks@<cursor>" the one that the cursor before it asked for.
	apiFetch: vi.fn<
		(
			event: unknown,
			method: string,
			path: string,
			body?: unknown,
			options?: { query?: { portfolioListId?: string; cursor?: string; limit?: number } }
		) => Promise<Response>
	>((_event, _method, path, _body, options) => {
		if (path !== '/v1/stocks')
			return Promise.resolve(Response.json({ items: [{ baseCurrency: 'USD' }] }));
		const { portfolioListId = '', cursor } = options?.query ?? {};
		const scoped = `${path}?${portfolioListId}`;
		const key = cursor ? `${path}@${cursor}` : api.responses.has(scoped) ? scoped : path;
		if (!api.responses.has(key)) return Promise.resolve(new Response(null, { status: 502 }));
		const next = api.responses.get(`${key}>`) as string | undefined;
		return Promise.resolve(
			Response.json(api.responses.get(key), {
				headers: next ? { 'x-next-cursor': next } : {}
			})
		);
	}),
	isAPIError: () => false
}));

const event = { locals: { locale: 'en', t: translator('en') } } as unknown as RequestEvent;

const stock = (n: number, symbol: string, shares: number, buyPrice: number) => ({
	id: `00000000-0000-0000-0000-00000000000${n}`,
	symbol,
	shares,
	buyPrice,
	buyDate: '2026-01-02',
	category: 'etf',
	createdAt: '2026-01-02T00:00:00Z'
});

const summary = {
	baseCurrency: 'USD',
	totalValue: 1100,
	totalCost: 900,
	unrealizedPnl: 100,
	realizedPnl: 0,
	cashBalance: 100,
	allocation: [],
	unpriced: ['BND']
};

beforeEach(() => {
	api.responses.clear();
	api.responses.set('/v1/stocks', [stock(1, 'VTI', 10, 90), stock(2, 'BND', 20, 70)]);
	api.responses.set('/v1/portfolio/summary', summary);
	api.responses.set('/v1/market/quote/batch', {
		quotes: [{ symbol: 'VTI', currency: 'USD', c: 100, d: 1, dp: 1, t: 0 }]
	});
});

describe('loadHoldingsViewModel with a holding the server could not price', () => {
	it('leaves it out of the figures and gives its row no value', async () => {
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.totalValue).toBe('$1,100.00');
		expect(vm.costBasis).toBe('$900.00');
		expect(vm.holdingsValue).toBe('$1,000.00');
		expect(vm.hero?.unpricedNote).toBe('Without BND: it has no price right now');
		const bnd = vm.positions.find((p) => p.symbol === 'BND');
		expect(bnd).toMatchObject({ hasPrice: false, lastPrice: 'No price', marketValue: '—' });
		expect(vm.positions.find((p) => p.symbol === 'VTI')?.hasPrice).toBe(true);
		expect(buildOnePageRows(vm.positions, 12).rows.at(-1)).toMatchObject({
			symbol: 'BND',
			hasPrice: false,
			marketValue: '—',
			totalGLPct: '—',
			chgPct: '—'
		});
	});

	it('leaves its cost out of the per-currency subtotals', async () => {
		api.responses.set('/v1/stocks', [
			stock(1, 'VTI', 10, 90),
			stock(2, 'BND', 20, 70),
			stock(3, 'ASML', 1, 500)
		]);
		api.responses.set('/v1/market/quote/batch', {
			quotes: [
				{ symbol: 'VTI', currency: 'USD', c: 100, t: 0 },
				{ symbol: 'ASML', currency: 'EUR', c: 600, t: 0 }
			]
		});
		const vm = await loadHoldingsViewModel(event, null, '');
		// VTI 1,000 plus cash 100: BND's 1,400 purchase cost is not in it.
		expect(vm.hero?.subtotals).toEqual(['€600.00', '$1,100.00']);

		// The same for one nothing prices that the summary does not list.
		api.responses.set('/v1/portfolio/summary', { ...summary, unpriced: undefined });
		const unlisted = await loadHoldingsViewModel(event, null, '');
		expect(unlisted.positions.find((p) => p.symbol === 'BND')?.hasPrice).toBe(false);
		expect(unlisted.hero?.subtotals).toEqual(['€600.00', '$1,100.00']);
	});
});

describe('the One page trend line with history', () => {
	const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
	beforeEach(() => {
		api.responses.set('/v1/portfolio/performance', {
			baseCurrency: 'USD',
			points: [3, 2, 1].map((n) => ({ date: daysAgo(n), value: 1000 }))
		});
	});

	it('says why there is no change while a holding is unpriced', async () => {
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.trendLabel).toBe('Without BND: it has no price right now');
	});

	it('keeps the prices date for a stale history', async () => {
		api.responses.set('/v1/portfolio/performance', {
			baseCurrency: 'USD',
			points: [12, 11, 10].map((n) => ({ date: daysAgo(n), value: 1000 }))
		});
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.trendLabel).toBe(`Prices as of ${civilDateLabel(daysAgo(10), 'en')}`);
	});

	it('is unchanged when only the summary is missing', async () => {
		api.responses.delete('/v1/portfolio/summary');
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.trendLabel).toBe('No portfolio trend yet');
	});
});

describe('loadHoldingsViewModel: unrealized gain and today', () => {
	beforeEach(() => {
		api.responses.set('/v1/portfolio/summary', { ...summary, dayChange: 10 });
		api.responses.set('/v1/pnl', {
			items: [{ symbol: 'VTI', currency: 'USD', currentPrice: 100, dayChange: 10 }]
		});
	});

	it('leaves the unpriced holding out of both, as out of the total', async () => {
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.unrealized).toEqual({ amount: '+$100.00', percent: '+11.11%', direction: 'up' });
		// 10 on a previous close of 1,090.
		expect(vm.today).toEqual({ amount: '+$10.00', percent: '+0.92%', direction: 'up' });
	});

	it('has no today without the per-holding previous closes', async () => {
		api.responses.delete('/v1/pnl');
		expect((await loadHoldingsViewModel(event, null, '')).today).toBeNull();
	});

	it('asks for no price history per holding', async () => {
		vi.mocked(apiFetch).mockClear();
		vi.mocked(apiJSON).mockClear();
		await loadHoldingsViewModel(event, null, '');
		const paths = [...vi.mocked(apiJSON).mock.calls, ...vi.mocked(apiFetch).mock.calls].map((c) =>
			String(c[2] ?? c[1])
		);
		expect(paths.filter((p) => /candle|history|spark/i.test(p))).toEqual([]);
	});
});

describe('loadHoldingsPoll', () => {
	const A = '11111111-1111-1111-1111-111111111111';
	const B = '22222222-2222-2222-2222-222222222222';
	const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
	const history = {
		baseCurrency: 'USD',
		points: [3, 2, 1].map((n) => ({ date: daysAgo(n), value: 900 }))
	};
	const one = (id: number, shares: number, currency: string) => {
		const value = shares * 100;
		return {
			stocks: [stock(id, 'VTI', shares, 90)],
			summary: {
				...summary,
				baseCurrency: currency,
				totalValue: value,
				totalCost: shares * 90,
				unrealizedPnl: shares * 10,
				cashBalance: 0,
				dayChange: shares,
				unpriced: []
			},
			pnl: {
				items: [
					{
						symbol: 'VTI',
						currency,
						shares,
						currentPrice: 100,
						marketValue: value,
						unrealizedPnl: shares * 10,
						dayChange: shares,
						weightPercent: 100
					}
				]
			}
		};
	};

	beforeEach(() => {
		for (const [id, data] of [
			[A, one(1, 10, 'EUR')],
			[B, one(2, 5, 'USD')]
		] as const) {
			api.responses.set(`/v1/stocks?${id}`, data.stocks);
			api.responses.set(`/v1/portfolio/summary?${id}`, data.summary);
			api.responses.set(`/v1/pnl?${id}`, data.pnl);
		}
		api.responses.set('/v1/portfolio/performance', history);
		api.responses.set('/v1/market/quote/batch', { quotes: [{ symbol: 'VTI', c: 100, t: 0 }] });
	});

	it('gives the chosen portfolio’s figures for a symbol held in two, in its currency', async () => {
		const poll = (await loadHoldingsPoll(event, null, A))!;
		expect(poll.rows).toHaveLength(1);
		expect(poll.rows[0]).toMatchObject({
			sharesRaw: '10',
			marketValue: '€1,000.00',
			todayGL: '+€10.00',
			totalGL: '+€100.00'
		});
		expect(poll.figures).toMatchObject({
			totalValue: '€1,000.00',
			holdingsValue: '€1,000.00',
			today: { amount: '+€10.00' },
			unrealized: { amount: '+€100.00' }
		});
		expect((await loadHoldingsPoll(event, null, B))!.rows[0].sharesRaw).toBe('5');
	});

	it('answers with the same figures and rows as the page load', async () => {
		const vm = await loadHoldingsViewModel(event, '1W', A);
		const poll = (await loadHoldingsPoll(event, '1W', A))!;
		for (const [key, value] of Object.entries(poll.figures))
			expect({ [key]: value }).toEqual({ [key]: vm[key as keyof typeof poll.figures] });
		expect(vm.positions[0]).toMatchObject(poll.rows[0]);
		expect(poll.at).toBeGreaterThanOrEqual(vm.loadedAt);
	});

	it.each(['/v1/stocks', '/v1/portfolio/summary', '/v1/portfolio/performance', '/v1/pnl'])(
		'answers nothing when %s fails',
		async (path) => {
			api.responses.delete(path);
			api.responses.delete(`${path}?${A}`);
			expect(await loadHoldingsPoll(event, null, A)).toBeNull();
		}
	);
});

describe('a zero change', () => {
	it('is printed without a sign, so the row stays neutral', async () => {
		const id = '33333333-3333-3333-3333-333333333333';
		api.responses.set(`/v1/stocks?${id}`, [stock(3, 'FLAT', 1, 100)]);
		api.responses.set(`/v1/portfolio/summary?${id}`, { ...summary, unpriced: [] });
		api.responses.set(`/v1/pnl?${id}`, {
			items: [
				{
					symbol: 'FLAT',
					currency: 'USD',
					shares: 1,
					currentPrice: 100,
					marketValue: 100,
					unrealizedPnl: -0.001,
					unrealizedPnlPercent: 0,
					dayChange: 0,
					dayChangePercent: -0
				}
			]
		});
		const [row] = (await loadHoldingsViewModel(event, null, id)).positions;
		for (const value of [row.todayGL, row.chgPct, row.totalGL, row.totalGLPct])
			expect(value).not.toMatch(/^[+−-]/);
	});
});

const quoteRequests = () =>
	vi
		.mocked(apiJSON)
		.mock.calls.filter((c) => c[2] === '/v1/market/quote/batch')
		.map((c) => (c[4] as { query: { symbols: string } }).query.symbols.split(','));
const quoteFor = (symbol: string) => ({ symbol, currency: 'USD', c: 100, t: 0 });
const loaders = [
	['the page load', () => loadHoldingsViewModel(event, null, '')],
	['the poll', () => loadHoldingsPoll(event, null, '')]
] as const;

describe.each(loaders)('the quotes %s asks for', (_name, load) => {
	beforeEach(() => {
		vi.mocked(apiJSON).mockClear();
		api.responses.set('/v1/portfolio/performance', { baseCurrency: 'USD', points: [] });
		api.responses.set('/v1/pnl', { items: [] });
	});

	it('leaves out what the summary could not price', async () => {
		await load();
		expect(quoteRequests()).toEqual([['VTI']]);
	});

	it('asks nothing, and still answers, when nothing has a price', async () => {
		api.responses.set('/v1/portfolio/summary', { ...summary, unpriced: ['VTI', 'BND'] });
		expect(await load()).not.toBeNull();
		expect(quoteRequests()).toEqual([]);
	});

	const many = Array.from({ length: 51 }, (_value, i) => 'S' + String(i).padStart(2, '0'));
	const holdMany = () => {
		api.responses.set(
			'/v1/stocks',
			[...many, 'S00', 'S01'].map((symbol, i) => stock(i, symbol, 1, 1))
		);
		api.responses.set('/v1/portfolio/summary', { ...summary, unpriced: [] });
	};

	it('asks each symbol once, 50 at a time, and takes every answer', async () => {
		holdMany();
		api.responses.set('/v1/market/quote/batch', (symbols: string[]) => ({
			quotes: symbols.map(quoteFor)
		}));
		const answer = (await load())!;
		expect(quoteRequests().map((q) => q.length)).toEqual([50, 1]);
		expect(new Set(quoteRequests().flat())).toEqual(new Set(many));
		const rows = 'rows' in answer ? answer.rows : answer.positions;
		expect(rows).toHaveLength(53);
		expect(rows.every((r) => r.marketValue === '$100.00')).toBe(true);
	});

	it('takes no quotes at all when one of the requests fails', async () => {
		holdMany();
		api.responses.set('/v1/market/quote/batch', (symbols: string[]) => {
			if (symbols.length === 1) throw new Error('no quote');
			return { quotes: symbols.map(quoteFor) };
		});
		const answer = await load();
		// Half the answers are not used: with no P&L either, nothing has a value.
		const rows = 'rows' in answer! ? answer.rows : answer!.positions;
		expect(rows.map((r) => r.marketValue)).toEqual(Array(53).fill('—'));
	});
});

describe('the rows of a symbol held in several positions', () => {
	const A = '11111111-1111-1111-1111-111111111111';
	const number = (s: string) => Number(s.replace('−', '-').replace(/[^0-9.-]/g, ''));
	const sum = (values: string[]) => values.reduce((n, v) => n + number(v), 0);

	it('add up to the strip', async () => {
		api.responses.set('/v1/stocks', [stock(1, 'VTI', 10, 80), stock(2, 'VTI', 5, 110)]);
		api.responses.set('/v1/portfolio/summary', {
			...summary,
			totalValue: 1600,
			totalCost: 1350,
			unrealizedPnl: 150,
			cashBalance: 100,
			dayChange: 30,
			unpriced: []
		});
		api.responses.set('/v1/pnl', {
			items: [
				{
					symbol: 'VTI',
					currency: 'USD',
					shares: 15,
					costBasis: 1350,
					currentPrice: 100,
					marketValue: 1500,
					unrealizedPnl: 150,
					unrealizedPnlPercent: 11.11,
					dayChange: 30,
					dayChangePercent: 2.04,
					weightPercent: 100
				}
			]
		});
		const vm = await loadHoldingsViewModel(event, null, A);
		const rows = vm.positions;
		expect(rows.map((r) => [r.marketValue, r.todayGL, r.totalGL, r.totalGLPct])).toEqual([
			['$1,000.00', '+$20.00', '+$200.00', '+25.00%'],
			['$500.00', '+$10.00', '−$50.00', '−9.09%']
		]);
		expect(rows.map((r) => r.costBasis)).toEqual(['$800.00', '$550.00']);
		expect(sum(rows.map((r) => r.marketValue))).toBe(number(vm.holdingsValue));
		expect(sum(rows.map((r) => r.todayGL))).toBe(number(vm.today!.amount));
		expect(sum(rows.map((r) => r.totalGL))).toBe(number(vm.unrealized!.amount));
		expect(sum(rows.map((r) => r.weightPct))).toBeCloseTo(100, 1);
		expect(rows.map((r) => r.rawGain)).toEqual([200, -50]);
	});
});

const item = (symbol: string, currency: string, shares: number, price: number) => ({
	symbol,
	currency,
	shares,
	costBasis: shares * 90,
	currentPrice: price,
	marketValue: shares * price,
	unrealizedPnl: shares * (price - 90),
	dayChange: shares,
	weightPercent: 50
});

describe('every position is loaded', () => {
	beforeEach(() => {
		vi.mocked(apiFetch).mockClear();
		api.responses.set('/v1/stocks', [stock(1, 'VTI', 1, 90)]);
		api.responses.set('/v1/stocks>', 'two');
		api.responses.set('/v1/stocks@two', [stock(2, 'BND', 1, 70)]);
		api.responses.set('/v1/stocks@two>', 'three');
		api.responses.set('/v1/stocks@three', [stock(3, 'ASML', 1, 500)]);
		api.responses.set('/v1/portfolio/performance', { baseCurrency: 'USD', points: [] });
		api.responses.set('/v1/pnl', { items: [] });
	});

	it.each([
		['the page load', async () => (await loadHoldingsViewModel(event, null, '')).positions],
		['the poll', async () => (await loadHoldingsPoll(event, null, ''))!.rows]
	] as const)('by %s, 200 at a time, following the cursor', async (_name, rows) => {
		expect(await rows()).toHaveLength(3);
		const asked = vi
			.mocked(apiFetch)
			.mock.calls.filter((c) => c[2] === '/v1/stocks')
			.map((c) => (c[4] as { query: { limit: number; cursor?: string } }).query);
		expect(asked.map((q) => [q.limit, q.cursor])).toEqual([
			[200, undefined],
			[200, 'two'],
			[200, 'three']
		]);
	});

	it('counts a failed further part as failed holdings', async () => {
		api.responses.delete('/v1/stocks@three');
		expect((await loadHoldingsViewModel(event, null, '')).hasLoadError).toBe(true);
		expect(await loadHoldingsPoll(event, null, '')).toBeNull();
	});
});

describe('the currency of a row and of the subtotals', () => {
	beforeEach(() => {
		api.responses.set('/v1/stocks', [stock(1, 'VTI', 10, 90), stock(3, 'ASML', 1, 90)]);
		api.responses.set('/v1/portfolio/summary', { ...summary, unpriced: [] });
		api.responses.set('/v1/portfolio/performance', { baseCurrency: 'USD', points: [] });
		api.responses.set('/v1/pnl', {
			items: [item('VTI', 'USD', 10, 100), item('ASML', 'EUR', 1, 600)]
		});
	});

	it('comes from the P&L when the quotes fail, on load and on poll', async () => {
		api.responses.delete('/v1/market/quote/batch');
		const vm = await loadHoldingsViewModel(event, null, '');
		const poll = (await loadHoldingsPoll(event, null, ''))!;
		for (const [figures, rows] of [
			[vm, vm.positions],
			[poll.figures, poll.rows]
		] as const) {
			expect(figures.hero?.subtotals).toEqual(['€600.00', '$1,100.00']);
			expect(figures.totalValue).toBe('€600.00 + $1,100.00');
			expect(figures.holdingsValue).toBe('—');
			expect(rows.map((r) => r.marketValue)).toEqual(['€600.00', '$1,000.00']);
		}
	});

	it('is the P&L’s even where the quote says otherwise, as with pence', async () => {
		api.responses.set('/v1/pnl', {
			items: [item('VTI', 'USD', 10, 100), item('ASML', 'GBP', 1, 6)]
		});
		api.responses.set('/v1/market/quote/batch', {
			quotes: [{ symbol: 'ASML', currency: 'GBp', c: 600, t: 0 }]
		});
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.hero?.subtotals).toEqual(['£6.00', '$1,100.00']);
		expect(vm.positions[0].marketValue).toBe('£6.00');
	});

	it('splits a symbol’s value over its positions in the subtotals, counted once', async () => {
		api.responses.set('/v1/stocks', [
			stock(1, 'VTI', 10, 90),
			stock(3, 'ASML', 1, 90),
			stock(4, 'ASML', 3, 90)
		]);
		api.responses.set('/v1/pnl', {
			items: [item('VTI', 'USD', 10, 100), item('ASML', 'EUR', 4, 600)]
		});
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.hero?.subtotals).toEqual(['€2,400.00', '$1,100.00']);
	});

	it.each([
		['fail', false],
		['answer', true]
	])('leaves a position it cannot match out of the subtotals when the quotes %s', async (_n, q) => {
		api.responses.set('/v1/stocks', [
			{ ...stock(1, 'VTI', 10, 90), currency: null },
			stock(3, 'ASML', 1, 90),
			stock(5, 'BND', 1, 70)
		]);
		api.responses.set('/v1/pnl', {
			items: [
				item('VTI', 'USD', 10, 100),
				item('VTI', 'GBP', 2, 7),
				item('ASML', 'EUR', 1, 600),
				item('BND', 'USD', 1, 70)
			]
		});
		if (q)
			api.responses.set('/v1/market/quote/batch', {
				quotes: [{ symbol: 'VTI', currency: 'USD', c: 100, t: 0 }]
			});
		else api.responses.delete('/v1/market/quote/batch');
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.hero?.subtotals).toEqual(['€600.00', '$170.00']);
		expect(vm.positions.find((r) => r.symbol === 'VTI')?.hasPrice).toBe(false);
	});

	it('counts an unpriced holding at its own cost when the summary is missing', async () => {
		api.responses.delete('/v1/portfolio/summary');
		api.responses.delete('/v1/market/quote/batch');
		api.responses.set('/v1/stocks', [
			stock(1, 'VTI', 10, 90),
			// Stored in pence, so is its cost.
			{ ...stock(3, 'ASML', 2, 3000), currency: 'GBp' }
		]);
		api.responses.set('/v1/pnl', { items: [item('VTI', 'USD', 10, 100)] });
		const vm = await loadHoldingsViewModel(event, null, '');
		expect(vm.positions.find((r) => r.symbol === 'ASML')?.costBasis).toBe('£60.00');
		expect(vm.hero?.subtotals).toEqual(['£60.00', '$1,000.00']);
	});

	describe('for a symbol with P&L in two currencies', () => {
		const load = async (currency: string | null) => {
			api.responses.set('/v1/stocks', [{ ...stock(1, 'VTI', 10, 90), currency }]);
			api.responses.set('/v1/pnl', {
				items: [item('VTI', 'USD', 10, 100), item('VTI', 'GBP', 2, 7)]
			});
			return (await loadHoldingsViewModel(event, null, '')).positions[0];
		};

		it.each([
			['USD', '$1,000.00'],
			// Stored in pence, priced in pounds.
			['GBp', '£14.00']
		])('takes the one in the position’s currency (%s)', async (currency, value) => {
			expect((await load(currency)).marketValue).toBe(value);
		});

		it.each([null, 'CHF'])('shows no figure when the position’s is %s', async (currency) => {
			api.responses.delete('/v1/market/quote/batch');
			expect(await load(currency)).toMatchObject({
				hasPrice: false,
				lastPrice: 'No price',
				marketValue: '—',
				todayGL: '—',
				totalGL: '—',
				totalGLPct: '—',
				weightPct: '—',
				rawGain: 0
			});
		});
	});
});
