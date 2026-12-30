import type { RequestEvent } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { civilDateLabel } from '#lib/as-of.js';
import { translator } from '#lib/i18n/index.js';
import {
	buildOnePageRows,
	loadHoldingsQuoteRows,
	loadHoldingsViewModel
} from './holdings.server.js';
import PositionQuote from './PositionQuote.svelte';
import PositionRow from './PositionRow.svelte';

const api = vi.hoisted(() => ({ responses: new Map<string, unknown>() }));

vi.mock('#lib/server/api.js', () => ({
	apiJSON: vi.fn<(event: unknown, method: string, path: string) => Promise<unknown>>(
		(_event, _method, path) =>
			api.responses.has(path)
				? Promise.resolve(api.responses.get(path))
				: Promise.reject(new Error(path))
	),
	apiFetch: vi.fn<() => Promise<Response>>(() =>
		Promise.resolve(Response.json({ items: [{ baseCurrency: 'USD' }] }))
	),
	isAPIError: () => false
}));

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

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

describe('a polled quote on a page row', () => {
	const polled = {
		id: '00000000-0000-0000-0000-000000000002',
		hasPrice: true,
		marketValue: '$1,555.00',
		changePositive: true,
		todayGL: '+$1.00',
		chgPct: '+0.07%',
		totalPositive: true,
		totalGL: '$0.00',
		totalGLPct: '0.00%'
	};
	const rowBody = async (symbol: string, quote = polled) => {
		const vm = await loadHoldingsViewModel(event, null, '');
		const row = vm.positions.find((p) => p.symbol === symbol)!;
		return render(PositionRow, {
			props: { row, quote, isPro: false, rangeKey: '1M', onaction: () => {} }
		}).body;
	};

	it('gives no value to a row the summary lists as unpriced', async () => {
		const body = await rowBody('BND');
		expect(body).toContain('No price');
		expect(body).not.toContain('$1,555.00');
	});

	it('refreshes a row that was priced at load', async () => {
		expect(await rowBody('VTI')).toContain('$1,555.00');
	});

	it('keeps the last price when a refresh brings none', async () => {
		const body = await rowBody('VTI', { ...polled, hasPrice: false, marketValue: '—' });
		expect(body).toContain('$1,000.00');
		expect(body).not.toContain('No price');
	});
});

describe('loadHoldingsQuoteRows', () => {
	it('gives the poll no value for a row nothing prices', async () => {
		const rows = await loadHoldingsQuoteRows(event);
		expect(rows.find((p) => p.symbol === 'BND')).toMatchObject({
			hasPrice: false,
			marketValue: '—',
			totalGL: '—'
		});
		expect(rows.find((p) => p.symbol === 'VTI')?.marketValue).toBe('$1,000.00');
	});
});

describe('PositionQuote', () => {
	const quote = {
		id: 'x',
		hasPrice: false,
		marketValue: '—',
		changePositive: false,
		todayGL: '—',
		chgPct: '—',
		totalPositive: false,
		totalGL: '—',
		totalGLPct: '—'
	};

	it('says "No price" once, with no change lines or colour', () => {
		const { body } = render(PositionQuote, { props: { row: quote } });
		expect(body.match(/No price/g)).toHaveLength(1);
		expect(body).not.toMatch(/Today|Total|—|data-direction|change-(up|down)/);
	});

	it('shows value and changes for a priced row', () => {
		const { body } = render(PositionQuote, {
			props: { row: { ...quote, hasPrice: true, marketValue: '$10.00' } }
		});
		expect(body).toContain('$10.00');
		expect(body).toContain('Today');
		expect(body).not.toContain('No price');
	});
});
