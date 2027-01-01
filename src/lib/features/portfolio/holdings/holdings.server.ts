import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { apiFetch, apiJSON } from '#lib/server/api.js';
import { formatFloat, formatShares, inputNumber } from '#lib/format.js';
import {
	ENRICHMENT_TIMEOUT_MS,
	fetchQuoteBatch,
	type QuoteBatchResponse,
	quoteRefreshStatusTime,
	fetchSentimentBySymbol,
	loadPortfolioSentimentRollup,
	parseUUID,
	quoteBySymbol,
	sentimentBadgeFor,
	sortStocksBySymbol,
	stockSymbols,
	uuidString,
	type PnlBySymbol,
	type PnlResponse,
	type QuoteResponse,
	type StockListItem,
	type SymbolSentiment,
	stockPages
} from '../market.server.js';
import { buildSentimentRollup } from '../sentiment.js';
import type { PerfRange } from './change.js';
import { holdingsComparators } from './sort.js';
import {
	buildHoldingsHeroVM,
	holdingsFigures,
	PERF_RANGES,
	portfolioRedirectURLForPortfolio,
	type HoldingValue,
	type PortfolioSummary
} from './hero-vm.js';
import { loadAccountCurrency } from '../account-currency.server.js';
import { money, percentPoints, signedMoney, signedPercent, type AppLocale } from '#lib/money.js';
import type {
	AddPositionFormVM,
	AssetFilterVM,
	EditPositionFormVM,
	HoldingsViewModel,
	OnePageRowVM,
	OtherShareLinkVM,
	PortfolioOptionVM,
	PositionQuoteVM,
	PositionRowVM,
	ShareLinkVM
} from './types.js';
import { formValue } from '#lib/form-value.js';
import { NEW_CATEGORIES } from './category.js';
import { failureSentence } from './client.js';
import { parseRange } from '#lib/ranges.js';

// Ports handlers/portfolio_data.go, quote_refresh.go (holdings half),
// portfolio_position*.go helpers, portfolio_onepage.go and pilot_following.go.

type Schemas = components['schemas'];
type ScenarioTargetResponse = Schemas['ScenarioTargetResponse'];

/** No "1D": history is recorded once a day. */
export const PORTFOLIO_TIME_RANGES: readonly string[] = PERF_RANGES;

/** The ?range= value, case-insensitively ('all' is 'ALL'); 1M when absent or unknown. */
export function normalizePortfolioTimeRange(r: string | null | undefined): PerfRange {
	return parseRange(r, PERF_RANGES, '1M');
}

export function portfolioAssetFilters(): AssetFilterVM[] {
	return [
		{ id: 'all', label: 'All' },
		{ id: 'stock', label: 'Stocks' },
		{ id: 'etf', label: 'ETFs' },
		{ id: 'crypto', label: 'Crypto' }
	];
}

/** time.Now().Format("2006-01-02") — the Go pod ran on UTC. */
export function today(): string {
	return new Date().toISOString().slice(0, 10);
}

/** api.Date.Format("2006-01-02") */
function dateOnly(raw: string): string {
	return (raw ?? '').slice(0, 10);
}

export function targetAlertDirection(scenario: string): string {
	return scenario.trim().toLowerCase() === 'bear' ? 'below' : 'above';
}

function mapTargetAlertsBySymbol(
	targets: ScenarioTargetResponse[]
): Map<string, ScenarioTargetResponse> {
	const out = new Map<string, ScenarioTargetResponse>();
	for (const t of targets) {
		const key = t.symbol.trim().toUpperCase();
		if (key) out.set(key, t);
	}
	return out;
}

/** `currency` (the raw stored code) is not in schema.d.ts yet. */
type HeldStock = StockListItem & { currency?: string | null };

/** api.MaxQuoteBatchSymbols */
const QUOTE_BATCH_LIMIT = 50;

const unpricedSymbols = (summary: PortfolioSummary | null | undefined) =>
	new Set((summary?.unpriced ?? []).map((s) => s.trim().toUpperCase()));

/**
 * The quotes for the holdings, for the page load and for the poll. A batch
 * fails whole when one symbol has no quote, so those the summary could not
 * price are not asked for; each symbol once, as many per request as the API
 * takes. Null when any request fails: half the currencies could add a mixed
 * portfolio up into one false total.
 */
async function fetchHoldingQuotes(
	event: RequestEvent,
	stocks: StockListItem[],
	summary: PortfolioSummary | null | undefined,
	signal: AbortSignal
): Promise<QuoteBatchResponse | null> {
	const unpriced = unpricedSymbols(summary);
	const symbols = [...new Set(stockSymbols(stocks))].filter((s) => !unpriced.has(s));
	const requests = [];
	for (let i = 0; i < symbols.length; i += QUOTE_BATCH_LIMIT)
		requests.push(fetchQuoteBatch(event, symbols.slice(i, i + QUOTE_BATCH_LIMIT), signal));
	const answers = await Promise.all(requests);
	if (answers.includes(null)) return null;
	return { quotes: answers.flatMap((a) => a?.quotes ?? []) };
}

/** Every holding of one portfolio (without one the API answers the default). */
export async function fetchStocks(
	event: RequestEvent,
	portfolioListId?: string,
	signal?: AbortSignal
) {
	const out: HeldStock[] = [];
	for await (const stocks of stockPages(event, portfolioListId, signal)) out.push(...stocks);
	return out;
}

/** P&L by symbol: a symbol held in two currencies has an item for each. */
type Pnl = Map<string, PnlBySymbol[]>;

/** null on failure, so callers fall back to quote-derived values. */
async function fetchPnl(event: RequestEvent, portfolioListId: string | undefined) {
	try {
		const resp = await apiJSON<PnlResponse>(event, 'GET', '/v1/pnl', undefined, {
			query: portfolioListId ? { portfolioListId } : undefined
		});
		const out: Pnl = new Map();
		for (const item of resp?.items ?? []) {
			const symbol = item.symbol.trim().toUpperCase();
			out.set(symbol, [...(out.get(symbol) ?? []), item]);
		}
		return out;
	} catch (err) {
		console.warn('portfolio pnl fetch failed', err);
		return null;
	}
}

const upper = (c: string | null | undefined) => (c ?? '').trim().toUpperCase();
/** Codes for a hundredth of a currency, as stored on a holding. */
export const MINOR_UNITS: Record<string, string> = {
	GBp: 'GBP',
	GBX: 'GBP',
	ZAc: 'ZAR',
	ILA: 'ILS'
};
/** The unit a stored currency code is priced in by the P&L: pence in pounds. */
const isoCurrency = (c: string | null | undefined) => MINOR_UNITS[(c ?? '').trim()] ?? upper(c);

/** An unpriced holding's cost in its own stored currency; null when it names none. */
function ownCost(stock: HeldStock): HoldingValue | null {
	const currency = isoCurrency(stock.currency);
	if (!currency) return null;
	const unit = (stock.currency ?? '').trim() in MINOR_UNITS ? 0.01 : 1;
	return { currency, value: stock.shares * stock.buyPrice * unit };
}

/**
 * The P&L item of a position: the symbol's only one, else the one in the
 * position's own currency. null when there are several and none is its own.
 */
function matchPnl(stock: HeldStock, pnl: Pnl | null): PnlBySymbol | null | undefined {
	const items = pnl?.get(stock.symbol.trim().toUpperCase());
	if (!items || items.length === 1) return items?.[0];
	const own = isoCurrency(stock.currency);
	return items.find((i) => own !== '' && isoCurrency(i.currency) === own) ?? null;
}

/** The shares and cost of the positions behind each P&L item. */
function pnlTotals(stocks: HeldStock[], pnl: Pnl | null) {
	const out: PnlTotals = new Map();
	for (const s of stocks) {
		const item = matchPnl(s, pnl);
		if (!item) continue;
		const total = out.get(item) ?? { shares: 0, cost: 0 };
		out.set(item, { shares: total.shares + s.shares, cost: total.cost + s.shares * s.buyPrice });
	}
	return out;
}

type PnlTotals = Map<PnlBySymbol, { shares: number; cost: number }>;

/**
 * The server's P&L is per symbol and currency. A position that is one of several
 * behind an item gets its part: value, today and weight by shares, its own share
 * of the cost, and the gain from those two.
 */
function positionPnl(
	stock: StockListItem,
	p: PnlBySymbol | undefined,
	total: { shares: number; cost: number } | undefined
): PnlBySymbol | undefined {
	if (!p || !total || !(total.shares > stock.shares)) return p;
	const part = stock.shares / total.shares;
	const of = (v: number) => v * part;
	const marketValue = of(p.marketValue ?? 0);
	// By the server's own cost, which is in the units of its value.
	const own = total.cost > 0 ? (stock.shares * stock.buyPrice) / total.cost : part;
	const costBasis = (p.costBasis ?? total.cost) * own;
	const unrealizedPnl = marketValue - costBasis;
	return {
		...p,
		costBasis,
		marketValue: p.marketValue == null ? p.marketValue : marketValue,
		unrealizedPnl,
		unrealizedPnlPercent: costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : undefined,
		dayChange: p.dayChange == null ? p.dayChange : of(p.dayChange),
		weightPercent: p.weightPercent == null ? p.weightPercent : of(p.weightPercent)
	};
}

/**
 * Whether the position has a market value: the one test for rows and subtotals.
 * P&L in two currencies, neither known to be its own, prices nothing: no figure
 * rather than the other one's.
 */
function hasPrice(
	stock: HeldStock,
	quotes: Map<string, QuoteResponse>,
	pnl: Pnl | null,
	unpriced?: Set<string>
): boolean {
	const symbol = stock.symbol.trim().toUpperCase();
	const item = matchPnl(stock, pnl);
	if (unpriced?.has(symbol) || item === null) return false;
	return (quotes.get(symbol)?.c ?? 0) > 0 || item?.currentPrice != null;
}

/** Every price-derived field of a row nothing prices. */
const NO_PRICE = {
	lastPrice: 'No price',
	marketValue: '—',
	netChg: '—',
	chgPct: '—',
	changePositive: false,
	todayGL: '—',
	totalGL: '—',
	totalGLPct: '—',
	totalPositive: false,
	weightPct: '—',
	rawGain: 0,
	rawWeight: 0
} satisfies Partial<PositionRowVM>;

/**
 * mapPositionRow. sentiments may be null — the quote refresh re-renders price
 * fragments only, never the row that carries the badge.
 */
export function mapPositionRow(
	stock: HeldStock,
	targets: Map<string, ScenarioTargetResponse> | null,
	quotes: Map<string, QuoteResponse>,
	pnl: Pnl | null,
	sentiments: Map<string, SymbolSentiment> | null,
	fmt: {
		currency: string | null;
		locale: AppLocale;
		/** Symbols the summary could not price; the quote poll has no summary. */
		unpriced?: Set<string>;
		/** The positions behind each P&L item, to split it over them. */
		totals?: PnlTotals;
	}
): PositionRowVM {
	const symbol = stock.symbol.trim().toUpperCase();
	const q = quotes.get(symbol);
	const item = matchPnl(stock, pnl);
	const p = item ? positionPnl(stock, item, fmt.totals?.get(item)) : undefined;
	// One order for every figure: the P&L's currency when it prices the holding
	// (a quote can be in pence while the P&L is in pounds), then the quote's,
	// then the portfolio's.
	const currency =
		(p?.currentPrice != null ? upper(p.currency) : '') || upper(q?.currency) || fmt.currency;
	const cash = (v: number) => money(v, currency, fmt.locale);
	const signedCash = (v: number) => signedMoney(v, currency, fmt.locale);
	const pct = (points: number) => signedPercent(points / 100, fmt.locale, 2);
	let subtitle = 'Holding';
	let notes = '';
	if (stock.notes && stock.notes.trim() !== '') {
		subtitle = stock.notes.trim();
		notes = subtitle;
	}
	const row: PositionRowVM = {
		id: uuidString(stock.id),
		symbol,
		sentiment: sentimentBadgeFor(sentiments, symbol),
		subtitle,
		sharesRaw: formatShares(stock.shares),
		buyPriceRaw: formatFloat(stock.buyPrice, 2),
		buyDate: dateOnly(stock.buyDate),
		notes,
		costBasis: cash(stock.shares * stock.buyPrice),
		category: stock.category,
		detailURL: '/portfolio/' + symbol.toLowerCase(),
		chgPct: '—',
		hasPrice: false,
		marketValue: '—',
		lastPrice: '—',
		netChg: '—',
		changePositive: false,
		todayGL: '—',
		totalGL: '—',
		totalGLPct: '—',
		totalPositive: false,
		weightPct: '—',
		rawGain: 0,
		rawWeight: 0,
		volume: '-',
		targetAlertPrice: '',
		targetAlertID: '',
		targetAlertDirection: ''
	};

	if (q) {
		row.marketValue = cash(stock.shares * q.c);
		row.lastPrice = cash(q.c);
		if (q.d !== undefined && q.d !== null) row.netChg = signedCash(q.d);
		if (q.dp !== undefined && q.dp !== null) {
			row.changePositive = q.dp >= 0;
			row.chgPct = pct(q.dp);
		}
	}

	// Server-computed P&L wins over quote-derived values when available.
	if (p) {
		if (p.costBasis != null) row.costBasis = cash(p.costBasis);
		if (p.currentPrice != null) row.lastPrice = cash(p.currentPrice);
		// Without a current price this is the purchase cost, not a value.
		if (p.currentPrice != null && p.marketValue != null) row.marketValue = cash(p.marketValue);
		if (p.dayChange != null) {
			row.todayGL = signedCash(p.dayChange);
			row.changePositive = p.dayChange >= 0;
		}
		if (p.dayChangePercent != null) row.chgPct = pct(p.dayChangePercent);
		// Without a live quote the backend falls back to cost basis, which
		// makes unrealized P&L a meaningless 0 — keep the placeholder then.
		if (p.currentPrice != null) {
			row.totalGL = signedCash(p.unrealizedPnl);
			row.totalPositive = p.unrealizedPnl >= 0;
			row.rawGain = p.unrealizedPnl;
			if (p.unrealizedPnlPercent != null) row.totalGLPct = pct(p.unrealizedPnlPercent);
		}
		if (p.weightPercent != null) {
			row.weightPct = percentPoints(p.weightPercent, fmt.locale);
			row.rawWeight = p.weightPercent;
		}
	}

	const alert = targets?.get(symbol);
	if (alert) {
		row.targetAlertPrice = cash(alert.targetPrice);
		row.targetAlertID = uuidString(alert.id);
		row.targetAlertDirection = targetAlertDirection(alert.scenario);
	}
	row.hasPrice = hasPrice(stock, quotes, pnl, fmt.unpriced);
	// What the blocks above derived without a price is the purchase cost or 0.
	if (row.hasPrice) return row;
	const own = ownCost(stock);
	return {
		...row,
		...NO_PRICE,
		...(own && { costBasis: money(own.value, own.currency, fmt.locale) })
	};
}

function emptyAddPosition(range: string): AddPositionFormVM {
	return {
		portfolioID: '',
		symbol: '',
		category: 'stock',
		shares: '',
		buyPrice: '',
		buyDate: today(),
		notes: '',
		range,
		error: '',
		currentPortfolioValue: 0
	};
}

/** One holding's market value and its currency (null when nothing names one). */
function holdingValue(
	stock: HeldStock,
	quotes: Map<string, QuoteResponse>,
	pnl: Pnl | null,
	totals: PnlTotals
): HoldingValue {
	// Counted only without a summary, at cost: the same cost as its row prints.
	const own = hasPrice(stock, quotes, pnl) ? null : ownCost(stock);
	if (own) return own;
	const item = matchPnl(stock, pnl);
	const p = item ? positionPnl(stock, item, totals.get(item)) : undefined;
	if (p?.currentPrice != null && p.marketValue != null)
		return { currency: upper(p.currency) || null, value: p.marketValue };
	const q = quotes.get(stock.symbol.trim().toUpperCase());
	const value =
		q && q.c > 0 ? stock.shares * q.c : (p?.marketValue ?? stock.shares * stock.buyPrice);
	return { currency: upper(q?.currency) || null, value };
}

/** LoadHoldingsViewModelForPortfolio */
export async function loadHoldingsViewModel(
	event: RequestEvent,
	timeRange: string | null,
	portfolioID: string
): Promise<HoldingsViewModel> {
	const selectedTimeRange = normalizePortfolioTimeRange(timeRange);
	const loadedAt = Date.now();
	const vm: HoldingsViewModel = {
		loadedAt,
		updatedAt: quoteRefreshStatusTime(new Date(loadedAt)),
		sentiment: buildSentimentRollup('', null, 0, 0, 0, 0, '', '', ''),
		portfolios: [],
		selectedPortfolio: '',
		heroLabel: 'Portfolio value',
		totalValue: '',
		heroSubtitle: '',
		trendLabel: 'No portfolio trend yet',
		chartLabels: [],
		chartValues: [],
		hero: null,
		selectedTimeRange,
		timeRanges: PORTFOLIO_TIME_RANGES,
		holdingsValue: '',
		costBasis: '',
		cashBalance: '',
		unrealized: null,
		today: null,
		positions: [],
		assetFilters: portfolioAssetFilters(),
		loadErrors: {},
		hasLoadError: false,
		errorMessage: '',
		isPro: false,
		showAddPosition: false,
		addPosition: emptyAddPosition(''),
		followingPilot: null
	};

	const listID = parseUUID(portfolioID);
	const q = listID ? { portfolioListId: listID } : undefined;
	const fail = (key: string) => (err: unknown) => {
		vm.loadErrors[key] = true;
		console.warn(`portfolio ${key} fetch failed`, err);
		return null;
	};

	// Wave 1 (8824553): everything that needs only the portfolio. The sentiment
	// roll-up is computed server-side from the portfolio, not from the symbols,
	// so it starts here instead of waiting for the holdings.
	const [core, targetsRes, rollup] = await Promise.all([
		fetchCore(event, q, selectedTimeRange, fail),
		apiJSON<ScenarioTargetResponse[]>(event, 'GET', '/v1/targets').catch(fail('targets')),
		loadPortfolioSentimentRollup(event, portfolioID)
	]);

	let stocks: HeldStock[] = core.stocks ?? [];
	if (vm.loadErrors.stocks && stocks.length === 0) {
		vm.hasLoadError = true;
		vm.errorMessage = "We couldn't load your holdings. Check your connection and try again.";
		return vm;
	}

	stocks = sortStocksBySymbol(stocks);
	const symbols = stocks.map((s) => s.symbol);
	// Wave 2: both need the symbols and nothing else, and each degrades on its
	// own budget, so they run side by side rather than adding up.
	const [quotes, sentiments] = await Promise.all([
		fetchHoldingQuotes(event, stocks, core.summary, AbortSignal.timeout(ENRICHMENT_TIMEOUT_MS)),
		fetchSentimentBySymbol(event, symbols)
	]);
	vm.sentiment = rollup;

	const { figures, rows, totalValue, asOfTrend } = buildFigures(event, {
		...core,
		stocks,
		quotes,
		targets: mapTargetAlertsBySymbol(targetsRes ?? []),
		sentiments,
		range: selectedTimeRange,
		portfolioID
	});
	Object.assign(vm, figures);
	vm.heroSubtitle = `${stocks.length} positions`;
	vm.trendLabel = asOfTrend;
	vm.positions = rows;
	vm.addPosition.currentPortfolioValue = totalValue;
	vm.addPosition.range = vm.selectedTimeRange;
	return vm;
}

/** What the figures and the rows are worked out from, apart from the quotes. */
async function fetchCore(
	event: RequestEvent,
	q: { portfolioListId: string } | undefined,
	range: PerfRange,
	fail: (key: string) => (err: unknown) => null
) {
	const [stocks, summary, performance, pnl, account] = await Promise.all([
		fetchStocks(event, q?.portfolioListId).catch(fail('stocks')),
		apiJSON<PortfolioSummary>(event, 'GET', '/v1/portfolio/summary', undefined, {
			query: q
		}).catch(fail('summary')),
		apiJSON<Schemas['PortfolioPerformanceResponse']>(
			event,
			'GET',
			'/v1/portfolio/performance',
			undefined,
			{ query: { ...q, range } }
		).catch(fail('performance')),
		fetchPnl(event, q?.portfolioListId),
		// Unscoped calls answer a default "USD"; the portfolios carry the real one.
		loadAccountCurrency(event)
	]);
	return { stocks, summary, performance, pnl, account };
}

/** The figures over the chart and in the strip: what the poll replaces with the rows. */
export type HoldingsFigures = Pick<
	HoldingsViewModel,
	| 'heroLabel'
	| 'totalValue'
	| 'hero'
	| 'holdingsValue'
	| 'cashBalance'
	| 'costBasis'
	| 'unrealized'
	| 'today'
	| 'chartLabels'
	| 'chartValues'
>;

/** The one rule for the figures and the rows, for the page load and for the poll. */
function buildFigures(
	event: RequestEvent,
	input: Awaited<ReturnType<typeof fetchCore>> & {
		/** Sorted by symbol. */
		stocks: HeldStock[];
		quotes: Awaited<ReturnType<typeof fetchQuoteBatch>>;
		targets: Map<string, ScenarioTargetResponse> | null;
		sentiments: Map<string, SymbolSentiment> | null;
		range: PerfRange;
		portfolioID: string;
	}
) {
	const { summary, performance, pnl, account, stocks, quotes, targets, sentiments } = input;
	const { range, portfolioID } = input;
	const out: HoldingsFigures = {
		heroLabel: '',
		totalValue: '',
		hero: null,
		holdingsValue: '',
		cashBalance: '',
		costBasis: '',
		unrealized: null,
		today: null,
		chartLabels: [],
		chartValues: []
	};
	let costBasis = 0;
	for (const s of stocks) costBasis += s.shares * s.buyPrice;
	const cashBalance = summary?.cashBalance ?? 0;
	// The hero is the portfolio at market prices: the summary's totalValue is
	// holdings at market plus cash, the same valuation the dashboard uses.
	// Without the summary only the purchase cost is known, and the label says so
	// rather than passing cost off as value.
	const atMarket = summary != null;
	const totalValue = atMarket ? summary.totalValue : costBasis + cashBalance;
	const holdingsValue = totalValue - cashBalance;
	const { locale, t } = event.locals;
	const quoteMap = quoteBySymbol(quotes);
	const totals = pnlTotals(stocks, pnl);

	// DS 2.0 P1: the figure in the data's currency, the change measured over the
	// range on screen, and honest stale / short / mixed-currency states. The
	// quotes say which currency each holding is in (API B3: the summary's
	// allocation rows all carry the base currency).
	const unpriced = unpricedSymbols(summary);
	const hero = buildHoldingsHeroVM({
		performance,
		summary,
		costBasis,
		// A holding without a price has only its cost, which may join a figure
		// labelled "at cost" (no summary) but never a value.
		holdings: stocks
			.filter((s) => !summary || hasPrice(s, quoteMap, pnl, unpriced))
			.map((s) => holdingValue(s, quoteMap, pnl, totals)),
		accountCurrency: account,
		scoped: parseUUID(portfolioID) != null,
		range,
		portfolioID,
		locale,
		now: new Date(),
		t
	});
	out.hero = hero;
	const gains = holdingsFigures({
		summary,
		currency: hero.currency,
		mixed: hero.subtotals != null,
		priced: stocks
			.filter((s) => hasPrice(s, quoteMap, pnl, unpriced))
			.map((s) => s.symbol.trim().toUpperCase()),
		pnl:
			pnl &&
			new Map(
				[...pnl].map(([s, items]) => [s, items.find((i) => i.dayChange == null) ?? items[0]])
			),
		locale
	});
	out.unrealized = gains.unrealized;
	out.today = gains.today;
	out.heroLabel = hero.heroLabel;
	out.totalValue = hero.totalValue || (hero.subtotals ?? []).join(' + ');
	if (hero.subtotals) {
		// A mixed-currency sum means nothing; cash is held in the base currency.
		out.holdingsValue = '—';
		out.costBasis = '—';
		out.cashBalance = money(cashBalance, hero.baseCurrency, locale);
	} else {
		out.holdingsValue = money(holdingsValue, hero.currency, locale);
		out.costBasis = money(atMarket ? summary.totalCost : costBasis, hero.currency, locale);
		out.cashBalance = money(cashBalance, hero.currency, locale);
	}
	if (hero.chart) {
		out.chartLabels = hero.chart.labels;
		out.chartValues = hero.chart.values;
	}
	const asOfTrend = hero.delta
		? `${hero.delta.text} ${hero.delta.basis}`
		: (hero.asOfCaption ??
			hero.historyNote ??
			// A line drawn without a change: a holding has no price, and the note says which.
			(hero.chart ? hero.unpricedNote : null) ??
			t('No portfolio trend yet'));

	const rowFmt = { currency: hero.baseCurrency, locale, unpriced, totals };
	const rows = stocks.map((s) => mapPositionRow(s, targets, quoteMap, pnl, sentiments, rowFmt));
	return { figures: out, rows, totalValue, asOfTrend };
}

/** A poll's answer: the rows and the figures over them, from one set of requests. */
export interface HoldingsPoll {
	/** When these requests started, to set against the page load's `loadedAt`. */
	at: number;
	figures: HoldingsFigures;
	rows: PositionQuoteVM[];
}

/**
 * The poll, for the portfolio and range on screen. Null when a request for the
 * holdings, summary, performance or P&L fails (without quotes the P&L still has
 * prices and currencies): the page then keeps its last good answer whole, never
 * half of a new one.
 */
export async function loadHoldingsPoll(
	event: RequestEvent,
	timeRange: string | null,
	portfolioID: string
): Promise<HoldingsPoll | null> {
	const at = Date.now();
	const range = normalizePortfolioTimeRange(timeRange);
	const listID = parseUUID(portfolioID);
	let failed = false;
	const core = await fetchCore(
		event,
		listID ? { portfolioListId: listID } : undefined,
		range,
		(key) => (err) => {
			failed = true;
			console.warn(`portfolio poll ${key} fetch failed`, err);
			return null;
		}
	);
	// The account's currency decides an unscoped page only.
	if (failed || !core.pnl || (!listID && core.account.currency === null && !core.account.mixed))
		return null;
	const stocks = sortStocksBySymbol(core.stocks ?? []);
	const quotes = await fetchHoldingQuotes(
		event,
		stocks,
		core.summary,
		AbortSignal.timeout(ENRICHMENT_TIMEOUT_MS)
	);
	const { figures, rows } = buildFigures(event, {
		...core,
		stocks,
		quotes,
		targets: null,
		sentiments: null,
		range,
		portfolioID
	});
	return {
		at,
		figures,
		rows: rows.map((r) => ({
			id: r.id,
			sharesRaw: r.sharesRaw,
			costBasis: r.costBasis,
			hasPrice: r.hasPrice,
			lastPrice: r.lastPrice,
			marketValue: r.marketValue,
			changePositive: r.changePositive,
			todayGL: r.todayGL,
			chgPct: r.chgPct,
			totalPositive: r.totalPositive,
			totalGL: r.totalGL,
			totalGLPct: r.totalGLPct,
			weightPct: r.weightPct,
			rawGain: r.rawGain,
			rawWeight: r.rawWeight
		}))
	};
}

/** GET /v1/portfolios (hand-written api.PortfolioPage). null on failure. */
export async function loadPortfolioOptions(
	event: RequestEvent
): Promise<PortfolioOptionVM[] | null> {
	try {
		const page = await apiJSON<{
			items?: { id: string; name: string; mode: string; isDefault?: boolean }[];
		}>(event, 'GET', '/v1/portfolios');
		return (page?.items ?? []).map((i) => ({
			id: i.id,
			name: i.name,
			mode: i.mode,
			...(i.isDefault ? { isDefault: true } : {})
		}));
	} catch {
		return null;
	}
}

// ---------------------------------------------------------------------------
// Position forms (portfolio_position.go, portfolio_position_actions.go)

/** Backend error body → readable reason (handlers.apiErrorMessage). */
function apiErrorMessage(body: string, fallback: string): string {
	if (!body) return fallback;
	let text = body.trim();
	if (text.startsWith('{')) {
		try {
			const payload = JSON.parse(text) as { reason?: unknown };
			text = typeof payload.reason === 'string' ? payload.reason.trim() : '';
		} catch {
			return fallback;
		}
	}
	if (text === '' || text.length > 180 || /^[A-Z][A-Z0-9_]+$/.test(text)) return fallback;
	return text;
}

/** handlers.pilotManagedReason: a 409 whose reason mentions a pilot follow. */
export function pilotManagedReason(status: number, body: string): string {
	if (status !== 409) return '';
	const reason = apiErrorMessage(body, '');
	return reason.toLowerCase().includes('pilot follow') ? reason : '';
}

export interface RawResult {
	status: number;
	body: string;
	ok: boolean;
	/** a transport error (Go's err != nil) */
	networkError: boolean;
}

export async function rawCall(
	event: RequestEvent,
	method: string,
	path: string,
	input?: unknown
): Promise<RawResult> {
	try {
		const res = await apiFetch(
			event,
			method,
			path,
			input === undefined ? null : JSON.stringify(input),
			{ headers: input === undefined ? {} : { 'Content-Type': 'application/json' } }
		);
		const body = await res.text();
		return { status: res.status, body, ok: res.ok, networkError: false };
	} catch {
		return { status: 0, body: '', ok: false, networkError: true };
	}
}

function goParseFloat(raw: string): number | null {
	const s = raw.trim();
	if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) && !/^[+-]?(inf|infinity|nan)$/i.test(s))
		return null;
	const v = Number(
		s.replace(/^\+?inf(inity)?$/i, 'Infinity').replace(/^-inf(inity)?$/i, '-Infinity')
	);
	return Number.isNaN(v) && !/nan/i.test(s) ? null : v;
}

function validDate(raw: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
	const [y, m, d] = raw.split('-').map(Number);
	const t = new Date(Date.UTC(y, m - 1, d));
	return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

const formStr = (f: FormData, k: string) => formValue(f, k).trim();

export interface StockRequest {
	symbol: string;
	shares: number;
	buyPrice: number;
	buyDate: string;
	category: string;
	notes?: string;
	portfolioListId?: string;
}

/** parseAddPositionRequest. An edit can keep the category its holding is `stored` under. */
export function parseAddPositionRequest(
	f: FormData,
	stored?: string
): {
	req: StockRequest | null;
	form: AddPositionFormVM;
	error: string;
} {
	const form: AddPositionFormVM = {
		portfolioID: formStr(f, 'portfolio'),
		symbol: formStr(f, 'symbol'),
		category: formStr(f, 'category'),
		shares: formStr(f, 'shares'),
		buyPrice: formStr(f, 'buy_price'),
		buyDate: formStr(f, 'buy_date'),
		notes: formStr(f, 'notes'),
		range: normalizePortfolioTimeRange(formValue(f, 'range')),
		error: '',
		currentPortfolioValue: 0
	};
	const current = goParseFloat(formStr(f, 'current_value'));
	if (current !== null && current > 0) form.currentPortfolioValue = current;

	const symbol = form.symbol.toUpperCase();
	if (symbol === '') return { req: null, form, error: 'Enter a symbol.' };
	const shares = goParseFloat(form.shares);
	if (shares === null || !(shares > 0))
		return { req: null, form, error: 'Enter a valid share amount.' };
	const buyPrice = goParseFloat(form.buyPrice);
	if (buyPrice === null || !(buyPrice > 0))
		return { req: null, form, error: 'Enter a valid buy price.' };
	if (!validDate(form.buyDate)) return { req: null, form, error: 'Enter a valid buy date.' };
	if (![...NEW_CATEGORIES, stored].includes(form.category))
		return { req: null, form, error: 'Choose a valid category.' };

	const req: StockRequest = {
		symbol,
		shares,
		buyPrice,
		buyDate: form.buyDate,
		category: form.category
	};
	if (form.notes !== '') req.notes = form.notes;
	const listID = parseUUID(form.portfolioID);
	if (listID) req.portfolioListId = listID;
	return { req, form, error: '' };
}

/** renderAddPositionForm defaults */
export function addPositionFormDefaults(form: AddPositionFormVM): AddPositionFormVM {
	return { ...form, buyDate: form.buyDate || today(), category: form.category || 'stock' };
}

/** No answer, or one without the confirmation: the change may have been saved. */
const unanswered = (res: RawResult) => res.networkError || res.ok;

export function createStockErrorMessage(res: RawResult): string {
	if (unanswered(res)) return failureSentence('add', 'unanswered');
	const pilot = pilotManagedReason(res.status, res.body);
	if (pilot) return pilot;
	if (res.body) {
		// Go unmarshalled into {reason, message, error string}; a Vapor error
		// body carries "error": true, which fails that unmarshal, so only
		// bodies without a boolean "error" reach this branch.
		try {
			const payload = JSON.parse(res.body) as Record<string, unknown>;
			const okShape = ['reason', 'message', 'error'].every(
				(k) => payload[k] === undefined || payload[k] === null || typeof payload[k] === 'string'
			);
			if (okShape) {
				for (const k of ['reason', 'message', 'error']) if (payload[k]) return payload[k] as string;
			}
		} catch {
			/* not JSON */
		}
	}
	if (res.status === 409) return 'This symbol is already in your portfolio.';
	return `Failed to create position (HTTP ${res.status}).`;
}

export function updateStockErrorMessage(res: RawResult): string {
	if (unanswered(res)) return failureSentence('edit', 'unanswered');
	return (
		pilotManagedReason(res.status, res.body) || `Failed to update position (HTTP ${res.status}).`
	);
}

export function sellStockErrorMessage(res: RawResult): string {
	if (unanswered(res)) return failureSentence('sell', 'unanswered');
	return pilotManagedReason(res.status, res.body) || `Failed to sell shares (HTTP ${res.status}).`;
}

export function createTargetErrorMessage(res: RawResult): string {
	if (unanswered(res)) return failureSentence('alert', 'unanswered');
	if (res.status === 403) return 'Price alerts require a Pro subscription.';
	return `Failed to save price alert (HTTP ${res.status}).`;
}

export { portfolioRedirectURLForPortfolio };

/** loadPositionForm: GET /v1/stocks/id/{id}. Throws a status for the caller to answer. */
export async function loadPositionForm(
	event: RequestEvent,
	rawID: string
): Promise<
	| { ok: true; stockID: string; form: EditPositionFormVM }
	| { ok: false; status: number; message: string }
> {
	const stockID = parseUUID(rawID);
	if (!stockID) return { ok: false, status: 400, message: 'Invalid position' };
	let stock: StockListItem;
	try {
		stock = await apiJSON<StockListItem>(event, 'GET', `/v1/stocks/id/${stockID}`);
		if (!stock) throw new Error('empty');
	} catch {
		return { ok: false, status: 404, message: 'Position not found' };
	}
	return {
		ok: true,
		stockID,
		form: {
			id: uuidString(stock.id),
			symbol: stock.symbol.toUpperCase(),
			category: stock.category,
			// In full: a form saved as it opened changes nothing.
			shares: inputNumber(stock.shares),
			buyPrice: inputNumber(stock.buyPrice),
			buyDate: dateOnly(stock.buyDate),
			notes: (stock.notes ?? '').trim(),
			range: '',
			portfolioID: '',
			error: ''
		}
	};
}

/** The portfolio and the category a holding has now; null when they cannot be read. */
export async function storedHolding(
	event: RequestEvent,
	stockID: string
): Promise<{ portfolioListId: string; category: string } | null> {
	try {
		const stock = await apiJSON<StockListItem | null>(event, 'GET', `/v1/stocks/id/${stockID}`);
		const portfolioListId = parseUUID(stock?.portfolioListId);
		return stock && portfolioListId ? { portfolioListId, category: stock.category } : null;
	} catch {
		return null;
	}
}

export async function lookupTargetForSymbol(
	event: RequestEvent,
	symbol: string
): Promise<ScenarioTargetResponse | null> {
	try {
		const targets = await apiJSON<ScenarioTargetResponse[]>(event, 'GET', '/v1/targets');
		const key = symbol.trim().toUpperCase();
		return (targets ?? []).find((t) => t.symbol.trim().toUpperCase() === key) ?? null;
	} catch {
		return null;
	}
}

export { goParseFloat, validDate, formStr };

// ---------------------------------------------------------------------------
// One page (portfolio_onepage.go)

export const ONE_PAGE_MAX_ROWS = 12;

export function buildOnePageRows(
	rows: PositionRowVM[],
	maxRows: number
): { rows: OnePageRowVM[]; other: string } {
	const sorted = [...rows].sort(holdingsComparators.weight);
	const out: OnePageRowVM[] = [];
	let rest = 0;
	sorted.forEach((r, i) => {
		if (i >= maxRows) {
			rest += r.rawWeight;
			return;
		}
		out.push({
			symbol: r.symbol,
			hasPrice: r.hasPrice,
			weight: r.weightPct,
			marketValue: r.marketValue,
			totalGLPct: r.totalGLPct,
			totalPositive: r.totalPositive,
			chgPct: r.chgPct,
			changePositive: r.changePositive
		});
	});
	return { rows: out, other: rest <= 0 ? '' : formatFloat(rest, 1) + '%' };
}

/** shareScope: only a real UUID passes through, else "all". */
export function shareScope(portfolioID: string | null | undefined): string {
	const id = (portfolioID ?? '').trim();
	return parseUUID(id) ? id : 'all';
}

interface PortfolioShareLink {
	slug: string;
	url: string;
	scope: string;
	createdAt: string;
}

/** The API answers ids in upper case; an address may carry them in either. */
const sameScope = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function otherShareLinks(links: PortfolioShareLink[], scope: string): OtherShareLinkVM[] {
	return links
		.filter((l) => !sameScope(l.scope, scope))
		.map((l) => ({
			scope: l.scope,
			url: l.url,
			label: l.scope === 'all' ? 'All portfolios' : 'A single portfolio'
		}));
}

export async function loadShareLink(event: RequestEvent, scope: string): Promise<ShareLinkVM> {
	const vm: ShareLinkVM = { scope, url: '', error: '', others: [] };
	let links: PortfolioShareLink[];
	try {
		links = (await apiJSON<PortfolioShareLink[]>(event, 'GET', '/v1/portfolio/share-links')) ?? [];
	} catch (err) {
		console.warn('load portfolio share links', err);
		return vm;
	}
	vm.url = links.find((l) => sameScope(l.scope, scope))?.url ?? '';
	vm.others = otherShareLinks(links, scope);
	return vm;
}

export async function createShareLink(event: RequestEvent, scope: string): Promise<ShareLinkVM> {
	try {
		const link = await apiJSON<PortfolioShareLink>(
			event,
			'POST',
			'/v1/portfolio/share-links/' + scope
		);
		const vm = await loadShareLink(event, scope);
		vm.url = link?.url ?? '';
		return vm;
	} catch (err) {
		console.warn('create portfolio share link', err);
		const vm = await loadShareLink(event, scope);
		vm.error = "Couldn't create a link. Try again.";
		return vm;
	}
}

export async function revokeShareLink(
	event: RequestEvent,
	scope: string,
	target: string
): Promise<ShareLinkVM> {
	let failed = false;
	try {
		await apiJSON(event, 'DELETE', '/v1/portfolio/share-links/' + target);
	} catch (err) {
		console.warn('revoke portfolio share link', err);
		failed = true;
	}
	const vm = await loadShareLink(event, scope);
	if (failed) vm.error = "Couldn't stop sharing. Try again.";
	return vm;
}
