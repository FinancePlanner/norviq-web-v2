import { describe, expect, it } from 'vitest';
import type { PnlBySymbol, QuoteResponse, StockListItem } from '../market.server.js';
import { mapPositionRow } from './holdings.server.js';

const MINUS = '−';
const NBSP = ' ';

const stock: StockListItem = {
	id: '00000000-0000-0000-0000-0000000000aa',
	symbol: 'asml',
	shares: 10,
	buyPrice: 600,
	buyDate: '2026-01-02',
	category: 'stock',
	createdAt: '2026-01-02T00:00:00Z'
};

const quote: QuoteResponse = {
	symbol: 'ASML',
	currency: 'EUR',
	c: 650.5,
	d: -3.2,
	dp: -0.49,
	t: 0
};

const pnl: PnlBySymbol = {
	symbol: 'ASML',
	currency: 'EUR',
	realizedPnl: 0,
	unrealizedPnl: 505,
	costBasis: 6000,
	currentPrice: 650.5,
	marketValue: 6505,
	unrealizedPnlPercent: 8.42,
	dayChange: -32,
	dayChangePercent: -0.49,
	weightPercent: 12.3
};

const row = (q: QuoteResponse | null, p: PnlBySymbol | null, locale: 'en' | 'pt-PT') =>
	mapPositionRow(
		stock,
		null,
		new Map(q ? [['ASML', q]] : []),
		new Map(p ? [['ASML', [p]]] : []),
		null,
		{ currency: 'USD', locale }
	);

describe('mapPositionRow (DS 2.0: one screen, one format)', () => {
	it('prints a pt-PT row with pt-PT separators in the holding’s own quote currency', () => {
		const r = row(quote, pnl, 'pt-PT');
		expect(r.marketValue).toBe(`6505,00${NBSP}€`);
		expect(r.costBasis).toBe(`6000,00${NBSP}€`);
		expect(r.lastPrice).toBe(`650,50${NBSP}€`);
		expect(r.todayGL).toBe(`${MINUS}32,00${NBSP}€`);
		expect(r.totalGL).toBe(`+505,00${NBSP}€`);
		expect(r.chgPct).toBe(`${MINUS}0,49%`);
		expect(r.totalGLPct).toBe('+8,42%');
		expect(r.weightPct).toBe('12,3%');
		expect(r.netChg).toBe(`${MINUS}3,20${NBSP}€`);
	});

	it('falls back to the portfolio currency when the holding has no quote', () => {
		const r = row(null, null, 'en');
		expect(r.costBasis).toBe('$6,000.00');
	});

	it('never prints a dollar sign when no currency is known', () => {
		const r = mapPositionRow(stock, null, new Map(), new Map(), null, {
			currency: null,
			locale: 'en'
		});
		expect(r.costBasis).toBe(`6,000.00${NBSP}—`);
	});
});

describe('mapPositionRow without a price', () => {
	it.each([
		['EUR', `€6,000.00`],
		// Stored in pence, so are its costs.
		['GBp', '£60.00']
	])('prints the cost in the position’s own currency (%s)', (currency, cost) => {
		const r = mapPositionRow(
			{ ...stock, currency },
			null,
			new Map([['ASML', { ...quote, currency: 'USD' }]]),
			new Map([['ASML', [{ ...pnl, currency: 'USD', currentPrice: undefined }]]]),
			null,
			{ currency: 'USD', locale: 'en', unpriced: new Set(['ASML']) }
		);
		expect(r).toMatchObject({ hasPrice: false, costBasis: cost });
	});

	const blank = {
		hasPrice: false,
		lastPrice: 'No price',
		marketValue: '—',
		netChg: '—',
		chgPct: '—',
		todayGL: '—',
		totalGL: '—',
		totalGLPct: '—',
		weightPct: '—',
		rawGain: 0,
		rawWeight: 0,
		changePositive: false,
		totalPositive: false
	};

	it('has a price from a quote or from the P&L', () => {
		expect(row(quote, null, 'en').hasPrice).toBe(true);
		expect(row(null, pnl, 'en').hasPrice).toBe(true);
	});

	it('prints no value when nothing prices it, but keeps the cost', () => {
		const r = row(null, null, 'en');
		expect(r).toMatchObject(blank);
		expect(r.costBasis).toBe('$6,000.00');
	});

	it('does not print the P&L cost fallback as a value', () => {
		const costOnly = { ...pnl, currentPrice: undefined, marketValue: 6000 };
		expect(row(null, costOnly, 'en')).toMatchObject(blank);
	});

	it('keeps the quote’s value over the P&L cost fallback', () => {
		const costOnly = { ...pnl, currentPrice: undefined, marketValue: 6000 };
		expect(row(quote, costOnly, 'en').marketValue).toBe('€6,505.00');
	});

	it('reads a zero quote as no price', () => {
		expect(row({ ...quote, c: 0 }, null, 'en')).toMatchObject(blank);
	});

	it('takes the summary’s word that a holding is unpriced', () => {
		const r = mapPositionRow(
			stock,
			null,
			new Map([['ASML', quote]]),
			new Map([['ASML', [pnl]]]),
			null,
			{ currency: 'USD', locale: 'en', unpriced: new Set(['ASML']) }
		);
		expect(r).toMatchObject(blank);
	});
});
