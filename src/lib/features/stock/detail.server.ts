// handlers/stock_detail_data.go (LoadStockDetailViewModel),
// stock_detail_market_depth.go and stock_detail_tabs_data.go
// (loadStockDetailTabData and the per-tab loaders).

import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { isAPIError } from '#lib/server/api.js';
import { formatShares, formatSignedPercent } from '#lib/format.js';
import { stockTabFeature } from '#lib/nav.js';
import {
	buildSentimentBadge,
	sentimentBadgeClass,
	headlineCountLabel
} from '#lib/components/norviq/sentiment.js';
import {
	countryName,
	exchangeName,
	marketCapCurrency,
	marketCapText,
	newestFirst,
	PRICE_CURRENCY,
	knownPrice,
	priceCurrency,
	shareCountText,
	priceFigures,
	workedOutIn
} from './figures.js';
import { civil } from '#lib/as-of.js';
import { compactMoney, money, type AppLocale } from '#lib/money.js';
import { categoryName } from '#lib/features/portfolio/holdings/category.js';
import {
	parseUUID,
	portfolioStock,
	type HeldStock
} from '#lib/features/portfolio/market.server.js';
import { loadEarningsVisualizerViewModel } from '#lib/features/portfolio/earningsviz/visualizer.server.js';
import { emptyVisualizer, type VisualizerVM } from '#lib/features/portfolio/earningsviz/types.js';
import { ask, part, troubleIn } from './ask.server.js';
import { loadAnalysisTab } from './analysis/load.server.js';
import { emptyAnalysisTab } from './analysis/types.js';
import { loadChartBuilderTab } from './builder/load.server.js';
import { loadCadenceTab } from './cadence/load.server.js';
import { emptyCadenceTab } from './cadence/types.js';
import { mapGradesConsensus, type GradesConsensusResponse } from './consensus.js';
import { emptyConsensus, type StatementRowVM } from './types.js';
import type { PriceSeries } from './price-series.js';
import type {
	CompareTabVM,
	DetailViewModel,
	EarningsTabVM,
	ForecastTabVM,
	NewsTabVM,
	SentimentTabVM,
	StatementsTabVM,
	TargetRowVM
} from './detail.js';
import { earningsRowVerdict, headlineEarningsStreak } from './earnings.js';
import {
	derefString,
	formatOptionalNumber,
	formatOptionalRatioPercent,
	formatOptionalSignedPercent,
	goDate,
	isoDate,
	labelTitle,
	optionalCompactMoney,
	optionalMoney,
	positionSymbolInitial
} from './format.js';
import {
	emptyCongress,
	emptyInsider,
	emptyInstitutional,
	insiderWindowTabDays,
	loadCongressTrades,
	loadInsiderActivity,
	loadInstitutionalOwnership,
	loadTechnicals,
	ownershipTabCongressRows,
	ownershipTabHolders,
	ownershipTabInsiderRows
} from './market-signals.server.js';

type S = components['schemas'];
const enc = encodeURIComponent;

/** The body on a 2xx, null on any failure. */
async function get<T>(...request: Parameters<typeof ask>): Promise<T | null> {
	return (await ask<T>(...request)).body;
}

export function emptyDetailViewModel(symbol: string, tab: string): DetailViewModel {
	return {
		symbol,
		activeTab: tab,
		hasLoadError: false,
		errorMessage: '',
		portfolio: '',
		holdingUnknown: false,
		positionID: '',
		hasPosition: false,
		isPro: false,
		billingUnknown: false,
		companyName: '',
		logo: '',
		symbolInitial: positionSymbolInitial(symbol),
		currentPrice: '—',
		price: null,
		positionValue: '—',
		positionGain: null,
		costBasis: '',
		return3M: '',
		return3MClass: '',
		return6M: '',
		return6MClass: '',
		returnYTD: '',
		returnYTDClass: '',
		return1Y: '',
		return1YClass: '',
		shares: '',
		buyPrice: '',
		boughtAt: null,
		buyDate: '',
		category: '',
		notes: '',
		hasProfile: false,
		exchange: '',
		industry: '',
		country: '',
		ipo: '',
		currency: '',
		estimateCurrency: '',
		marketCap: '',
		sharesOutstanding: '',
		website: '',
		hasValuation: false,
		bearRange: '',
		baseRange: '',
		bullRange: '',
		valuationRationale: '',
		valuationTargetDate: '',
		targets: [],
		consensus: emptyConsensus(),
		basicFinancials: { hasData: false, error: '', metrics: [], yearRange: null },
		chartBuilder: { groups: [], error: '' },
		statements: emptyStatements(),
		analysis: emptyAnalysisTab(),
		compare: emptyCompare(),
		news: emptyNews(),
		cadence: emptyCadenceTab(),
		earnings: emptyEarnings(),
		earningsVisualizer: null,
		ownership: {
			hasData: false,
			trouble: '',
			insider: emptyInsider(),
			institutional: emptyInstitutional(),
			congress: emptyCongress()
		},
		technicals: { present: false }
	};
}

const emptyStatements = (): StatementsTabVM => ({
	hasData: false,
	trouble: '',
	troubles: { balanceSheet: '', cashFlow: '', ratios: '' },
	balanceSheet: [],
	cashFlow: [],
	ratioRows: [],
	balancePeriod: '',
	cashFlowPeriod: '',
	ratiosPeriod: ''
});
const emptyCompare = (): CompareTabVM => ({
	hasData: false,
	trouble: '',
	peers: [],
	selectedPeer: '',
	rows: [],
	chart: null
});
const emptyNews = (): NewsTabVM => ({ hasData: false, trouble: '', articles: [] });
const emptyEarnings = (): EarningsTabVM => ({
	hasData: false,
	trouble: '',
	error: '',
	streakHeadline: '',
	streakTone: '',
	events: []
});
const emptyForecast = (): ForecastTabVM => ({
	hasData: false,
	trouble: '',
	scenarios: [],
	chart: null,
	currency: null
});

function emptySentiment(): SentimentTabVM {
	return {
		hasData: false,
		trouble: '',
		symbol: '',
		aggregateLabel: '',
		postCount: 0,
		posts: [],
		badge: { hasReading: false, label: '' },
		hasDaily: false,
		asOf: '',
		sourceLabel: '',
		themes: [],
		summary: '',
		history: null
	};
}

/**
 * findPortfolioStock: a transport failure is an error, and a refusal leaves the
 * holding unknown. Without a session it counts as not held.
 */
async function findPortfolioStock(
	event: RequestEvent,
	symbol: string,
	rawPortfolio: string | null
): Promise<{ item: HeldStock | null; unknown: boolean; error: unknown }> {
	try {
		const item = await portfolioStock(event, symbol, rawPortfolio);
		return { item, unknown: false, error: null };
	} catch (err) {
		if (isAPIError(err)) return { item: null, unknown: err.status !== 401, error: null };
		return { item: null, unknown: false, error: err };
	}
}

function formatPriceRange(r: S['PriceRange'], currency: string | null, locale: AppLocale): string {
	// The dash of an unknown currency stands once, behind the range.
	const low = money(r.low, currency, locale).replace(/\s—$/, '');
	return `${low} - ${money(r.high, currency, locale)}`;
}

/** An image address for the page, or '': https only, as the page itself is. */
function httpsURL(raw: string | null | undefined): string {
	const url = (raw ?? '').trim();
	return url.startsWith('https://') ? url : '';
}

function coalesceOptional(...values: (string | null | undefined)[]): string {
	for (const v of values) {
		const t = (v ?? '').trim();
		if (t) return t;
	}
	return '';
}

/**
 * This year's return, or null while its closes still end in the old year: until
 * the first close of January the API measures the year before.
 */
function thisYearsReturn(returns: PeriodReturns): number | null {
	const { asOf, yearToDate } = returns;
	if (asOf && civil(asOf).y !== new Date().getUTCFullYear()) return null;
	return yearToDate ?? null;
}

/** The API also sends the one-year return, which the generated schema lacks. */
type PeriodReturns = S['StockPeriodReturnsResponse'] & { oneYear?: number | null };

/** How long the page's stream stays open for the chart. */
const SERIES_TIMEOUT_MS = 10_000;

/** GET /v1/market/price-chart/{symbol}, which the generated schema lacks. */
interface PriceChartResponse {
	currency?: string | null;
	points?: { date: string; close: number }[] | null;
}

/**
 * Five years of daily closes for Overview's chart, which cuts the shorter ranges
 * out of them. Never rejects: null when the request fails, the plan does not
 * cover the stock (402), the provider is at its limit (503) or too slow, or there
 * are none.
 */
export async function loadPriceSeries(
	event: RequestEvent,
	symbol: string
): Promise<PriceSeries | null> {
	const chart = await get<PriceChartResponse>(
		event,
		`/v1/market/price-chart/${enc(symbol)}`,
		{ range: '5Y' },
		'price chart',
		AbortSignal.timeout(SERIES_TIMEOUT_MS)
	);
	const points = newestFirst(chart?.points ?? [])
		.toReversed()
		.filter((p) => p.close > 0)
		.map((p) => ({ date: isoDate(p.date), close: p.close }));
	if (points.length === 0) return null;
	const currency = (chart?.currency ?? '').trim();
	// The server fills in dollars when its source names no currency, so outside
	// US listings a dollar says nothing.
	const assumed = currency === PRICE_CURRENCY && priceCurrency(symbol) === null;
	return { currency: assumed ? null : currency || null, points };
}

export async function loadStockDetailViewModel(
	event: RequestEvent,
	rawSymbol: string,
	rawPortfolio: string | null,
	tab: string,
	comparePeer: string,
	earningsFiling: string,
	isPro: boolean,
	billingUnknown = false
): Promise<DetailViewModel> {
	const symbol = rawSymbol.trim().toUpperCase();
	const vm = emptyDetailViewModel(symbol, tab);
	vm.billingUnknown = billingUnknown;
	vm.portfolio = parseUUID(rawPortfolio) ?? '';
	if (symbol === '') {
		vm.hasLoadError = true;
		vm.errorMessage = 'Stock detail is unavailable right now.';
		return vm;
	}

	const { item: position, unknown, error } = await findPortfolioStock(event, symbol, rawPortfolio);
	vm.holdingUnknown = unknown;
	if (error) {
		vm.hasLoadError = true;
		vm.errorMessage = "We couldn't load this holding. Check your connection and try again.";
		return vm;
	}
	if (position) {
		vm.hasPosition = true;
		vm.positionID = position.id.toLowerCase();
		vm.shares = formatShares(position.shares);
		vm.buyDate = goDate(position.buyDate);
		vm.category = categoryName(position.category);
		const notes = (position.notes ?? '').trim();
		if (notes) vm.notes = notes;
	}

	const s = enc(symbol);
	const [market, profile, valuation, periodReturns, targets] = await Promise.all([
		get<S['StockDetailsResponse']>(event, '/v1/market/details', { symbol }, 'market details'),
		get<S['CompanyProfileResponse']>(
			event,
			`/v1/market/profile/${s}`,
			undefined,
			'company profile'
		),
		get<S['StockValuationRequest']>(
			event,
			`/v1/stocks/symbol/${s}/valuation`,
			undefined,
			'valuation'
		),
		get<PeriodReturns>(event, `/v1/market/returns/${s}`, undefined, 'period returns'),
		get<S['ScenarioTargetResponse'][]>(event, '/v1/targets', undefined, 'targets')
	]);

	const { locale } = event.locals;
	const priceIn = priceCurrency(symbol);
	const targetRows: TargetRowVM[] = [];
	for (const target of targets ?? []) {
		if (target.symbol.trim().toUpperCase() !== symbol) continue;
		targetRows.push({
			scenario: labelTitle(target.scenario),
			targetPrice: money(target.targetPrice, priceIn, locale),
			price: target.targetPrice,
			targetDate: target.targetDate ? goDate(target.targetDate) : ''
		});
	}

	const price = knownPrice(market?.latestPrice);
	const figures = priceFigures(symbol, price, position, locale);
	vm.currentPrice = figures.currentPrice;
	vm.price = price;
	Object.assign(vm, figures.position);

	if (periodReturns) {
		[vm.return3M, vm.return3MClass] = formatOptionalSignedPercent(periodReturns.threeMonth, locale);
		[vm.return6M, vm.return6MClass] = formatOptionalSignedPercent(periodReturns.sixMonth, locale);
		[vm.returnYTD, vm.returnYTDClass] = formatOptionalSignedPercent(
			thisYearsReturn(periodReturns),
			locale
		);
		[vm.return1Y, vm.return1YClass] = formatOptionalSignedPercent(periodReturns.oneYear, locale);
	}

	// Both are part of Pro: for a free account the API only refuses them. While the
	// plan is unknown its answer decides, so a paying account keeps them.
	if (isPro || billingUnknown) await loadStockOverviewMarketDepth(event, vm);

	// Only the name: this answer's day change is 0 when it has none.
	if (vm.companyName === '' && market?.company) vm.companyName = market.company;
	vm.targets = targetRows;

	if (profile) {
		vm.hasProfile = true;
		vm.companyName = coalesceOptional(profile.name, profile.ticker);
		vm.logo = httpsURL(profile.logo);
		vm.exchange = exchangeName(profile.exchange);
		vm.industry = (profile.finnhubIndustry ?? '').trim();
		vm.country = countryName(profile.country, locale);
		vm.currency = (profile.currency ?? '').trim();
		vm.estimateCurrency = (profile.estimateCurrency ?? '').trim();
		vm.website = (profile.weburl ?? '').trim();
		vm.ipo = profile.ipo ? goDate(profile.ipo) : '';
		vm.marketCap = marketCapText(
			profile.marketCapitalization ?? null,
			marketCapCurrency(profile),
			locale
		);
		vm.sharesOutstanding = shareCountText(profile.shareOutstanding, locale);
	}
	if (vm.companyName === '') vm.companyName = symbol;

	if (valuation) {
		vm.hasValuation = true;
		vm.bearRange = formatPriceRange(valuation.bearCase, priceIn, locale);
		vm.baseRange = formatPriceRange(valuation.baseCase, priceIn, locale);
		vm.bullRange = formatPriceRange(valuation.bullCase, priceIn, locale);
		if (valuation.rationale != null) vm.valuationRationale = valuation.rationale.trim();
		if (valuation.targetDate) vm.valuationTargetDate = goDate(valuation.targetDate);
	}

	await loadStockDetailTabData(event, vm, comparePeer, earningsFiling, isPro);
	return vm;
}

// ---------------------------------------------------------------------------
// stock_detail_market_depth.go

async function loadStockOverviewMarketDepth(event: RequestEvent, vm: DetailViewModel) {
	const s = enc(vm.symbol);
	/** What was made of an answer, or `missing` without a readable one. */
	const read = async <Body, VM>(
		answer: Promise<Body | null>,
		map: (body: Body) => VM,
		missing: VM
	) => {
		const body = await answer;
		try {
			return body ? map(body) : missing;
		} catch (err) {
			console.warn('stock ratios or ratings could not be read', vm.symbol, err);
			return missing;
		}
	};
	[vm.consensus, vm.basicFinancials] = await Promise.all([
		read(
			get<GradesConsensusResponse[]>(event, `/v1/market/grades-consensus/${s}`),
			mapGradesConsensus,
			{ ...vm.consensus, error: 'Could not load analyst consensus.' }
		),
		read(
			get<S['BasicFinancialsResponse']>(event, `/v1/market/basic-financials/${s}`),
			(body) => mapBasicFinancials(body, priceCurrency(vm.symbol)),
			{ ...vm.basicFinancials, error: 'Could not load basic financials.' }
		)
	]);
}

type Metric = Record<string, unknown> | null | undefined;
type Series = Record<string, Record<string, { period: string; v: number }[]>> | null | undefined;

function metricNumber(metric: Metric, key: string): number | null {
	if (!metric) return null;
	const raw = metric[key];
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
	return raw;
}

function metricPercentFraction(metric: Metric, key: string): number | null {
	const v = metricNumber(metric, key);
	return v == null ? null : v / 100;
}

function seriesLatestValue(series: Series, metricKey: string, frequency: string): number | null {
	const points = series?.[frequency]?.[metricKey];
	if (!points || points.length === 0) return null;
	const sorted = [...points].sort((a, b) =>
		a.period > b.period ? -1 : a.period < b.period ? 1 : 0
	);
	return sorted[0].v;
}

function resolvedPERatio(metric: Metric): number | null {
	for (const key of [
		'peTTM',
		'peBasicExclExtraTTM',
		'peExclExtraTTM',
		'peAnnual',
		'peNormalizedAnnual',
		'forwardPE'
	]) {
		const v = metricNumber(metric, key);
		if (v != null) return v;
	}
	return null;
}

function resolvedNetMargin(metric: Metric, series: Series): number | null {
	return (
		metricPercentFraction(metric, 'netProfitMarginTTM') ??
		metricPercentFraction(metric, 'netProfitMarginAnnual') ??
		seriesLatestValue(series, 'netMargin', 'quarterly') ??
		seriesLatestValue(series, 'netMargin', 'annual')
	);
}

function resolvedCurrentRatio(metric: Metric, series: Series): number | null {
	return (
		metricNumber(metric, 'currentRatioQuarterly') ??
		metricNumber(metric, 'currentRatioAnnual') ??
		seriesLatestValue(series, 'currentRatio', 'quarterly') ??
		seriesLatestValue(series, 'currentRatio', 'annual')
	);
}

export function mapBasicFinancials(
	data: S['BasicFinancialsResponse'],
	priceIn: string | null
): DetailViewModel['basicFinancials'] {
	const metric = data.metric as Metric;
	const series = data.series as unknown as Series;
	const rows: StatementRowVM[] = [];
	const pe = resolvedPERatio(metric);
	if (pe != null) rows.push({ label: 'P/E ratio', value: formatOptionalNumber(pe) });
	const margin = resolvedNetMargin(metric, series);
	if (margin != null) rows.push({ label: 'Net margin', value: formatOptionalRatioPercent(margin) });
	const ratio = resolvedCurrentRatio(metric, series);
	if (ratio != null) rows.push({ label: 'Current ratio', value: formatOptionalNumber(ratio) });
	const beta = metricNumber(metric, 'beta');
	if (beta != null) rows.push({ label: 'Beta', value: formatOptionalNumber(beta) });
	for (const spec of [
		{ key: 'salesPerShare', label: 'Sales/share', format: formatOptionalNumber },
		{ key: 'currentRatio', label: 'Current ratio (annual)', format: formatOptionalNumber },
		{ key: 'netMargin', label: 'Net margin (annual)', format: formatOptionalRatioPercent }
	]) {
		const value = seriesLatestValue(series, spec.key, 'annual');
		if (value != null) rows.push({ label: spec.label, value: spec.format(value) });
	}
	// In the page's header, not in the rows.
	const high = metricNumber(metric, '52WeekHigh');
	const low = metricNumber(metric, '52WeekLow');
	const yearRange = high != null && low != null ? { low, high, currency: priceIn } : null;
	return { hasData: rows.length > 0, error: '', metrics: rows, yearRange };
}

// ---------------------------------------------------------------------------
// stock_detail_tabs_data.go

/** How long the page's stream stays open for a part that comes later. */
const PART_TIMEOUT_MS = 30_000;

async function loadStockDetailTabData(
	event: RequestEvent,
	vm: DetailViewModel,
	comparePeer: string,
	earningsFiling: string,
	isPro: boolean
) {
	const tab = vm.activeTab.trim().toLowerCase();
	if (stockTabFeature(tab) !== '' && !isPro) {
		// Not asked for: a lock is over it.
		if (!vm.billingUnknown) return;
		// Ownership is not asked for.
		if (tab === 'ownership') {
			vm.ownership.trouble = 'refused';
			return;
		}
	}
	const { symbol } = vm;
	switch (tab) {
		case '':
		case 'overview':
			try {
				vm.technicals = await loadTechnicals(event, symbol);
			} catch (err) {
				console.warn('stock technicals fetch failed', symbol, err);
			}
			return;
		case 'cadence':
			vm.cadence = await loadCadenceTab(event, symbol);
			return;
		case 'financials':
			[vm.chartBuilder, vm.statements] = await Promise.all([
				loadChartBuilderTab(event, symbol).catch((err: unknown) => {
					console.warn('stock chart metrics could not be read', symbol, err);
					return { groups: [], error: 'Could not load the metric catalog.' };
				}),
				part('statements', emptyStatements(), () => loadStatements(event, symbol, vm.currency))
			]);
			return;
		case 'valuation': {
			const reports = reportingCurrency(event, symbol, vm.currency);
			vm.analysis = await part('analysis', emptyAnalysisTab(), () =>
				loadAnalysisTab(
					event,
					symbol,
					reports.then((currency) => ({
						basics: vm.basicFinancials.metrics,
						consensus: vm.consensus,
						currencies: {
							price: priceCurrency(symbol),
							reports: currency || null,
							mixed: workedOutIn(currency)
						},
						locale: event.locals.locale
					}))
				)
			);
			// The forecast, which comes later, needs it too: see loadForecast.
			vm.currency = await reports;
			return;
		}
		case 'earnings': {
			const visualizer = loadVisualizer(event, symbol, earningsFiling, vm.currency);
			// The income statement is asked for anyway, and names its currency.
			const reports = visualizer.then(({ currency }) => vm.currency || currency);
			[vm.earningsVisualizer, vm.earnings] = await Promise.all([
				visualizer,
				part('earnings', emptyEarnings(), () => loadEarnings(event, symbol, reports))
			]);
			return;
		}
		case 'news':
			// The sentiment comes later: see loadSentiment.
			vm.news = await part('news', emptyNews(), () => loadNews(event, symbol));
			return;
		case 'ownership':
			return loadStockOwnershipTab(event, vm);
		case 'compare':
			vm.compare = await part('comparison', emptyCompare(), () =>
				loadCompare(event, vm, comparePeer)
			);
	}
}

/**
 * What retail investors say of a stock, for News, which does not wait for it. Never
 * rejects.
 */
export function loadSentiment(event: RequestEvent, symbol: string): Promise<SentimentTabVM> {
	return part('sentiment', emptySentiment(), async () => {
		const signal = AbortSignal.timeout(PART_TIMEOUT_MS);
		const { body, trouble } = await ask<S['TickerSentimentResponse']>(
			event,
			`/v1/insights/tickers/${enc(symbol)}/sentiment`,
			{ days: 14, limit: 20 },
			'ticker sentiment',
			signal
		);
		if (!body) return { ...emptySentiment(), trouble };
		const aggregate = body.aggregate as { label: string; postCount: number };
		const posts = body.posts as {
			author?: string | null;
			authorHandle?: string | null;
			text: string;
			url?: string | null;
			sentimentLabel: string;
		}[];
		const tab: SentimentTabVM = {
			...emptySentiment(),
			hasData: posts.length > 0,
			symbol: body.symbol,
			aggregateLabel: aggregate.label,
			postCount: aggregate.postCount,
			posts: posts.map((post) => ({
				author: derefString(post.author),
				handle: derefString(post.authorHandle),
				text: post.text.trim(),
				url: derefString(post.url),
				sentimentLabel: post.sentimentLabel
			}))
		};
		// Without the day's reading the posts stay.
		return part('daily sentiment', tab, () => withDailySentiment(event, tab, signal)).then(
			(daily) => (daily.hasData ? { ...daily, trouble: '' } : daily)
		);
	});
}

async function withDailySentiment(
	event: RequestEvent,
	tab: SentimentTabVM,
	signal: AbortSignal
): Promise<SentimentTabVM> {
	const { body: batch, trouble } = await ask<S['SymbolSentimentBatchResponse']>(
		event,
		'/v1/insights/sentiment/symbols',
		{ symbols: tab.symbol },
		'sentiment batch',
		signal
	);
	const reading = batch?.symbols?.[tab.symbol.toUpperCase()];
	if (!reading) return { ...tab, trouble };

	const themes = reading.themes as
		| {
				summary?: string | null;
				themes: { label: string; stance: string; evidenceCount: number }[];
		  }
		| null
		| undefined;
	const daily: SentimentTabVM = {
		...tab,
		hasDaily: true,
		hasData: true,
		asOf: reading.asOfDate,
		badge: buildSentimentBadge(reading.label, reading.score, reading.delta1d, reading.postCount),
		sourceLabel: describeSentimentSources(reading.sourceCounts),
		summary: derefString(themes?.summary),
		themes: (themes?.themes ?? []).map((theme) => ({
			label: theme.label,
			stance: theme.stance,
			stanceCSS: sentimentBadgeClass(theme.stance),
			evidence: headlineCountLabel(theme.evidenceCount)
		}))
	};
	return part('sentiment history', daily, async () => {
		const history = await get<S['SymbolSentiment'][]>(
			event,
			`/v1/insights/sentiment/history/${enc(tab.symbol)}`,
			{ limit: 30 },
			'sentiment history',
			signal
		);
		const scored = (history ?? []).flatMap((row) =>
			row.score == null ? [] : [{ date: isoDate(row.asOfDate), score: row.score * 100 }]
		);
		return scored.length < 2 ? daily : { ...daily, history: scored };
	});
}

function describeSentimentSources(counts: S['SentimentSourceCounts']): string {
	const entries = [
		{ label: 'X', count: counts.x },
		{ label: 'Reddit', count: counts.reddit },
		{ label: 'StockTwits', count: counts.stocktwits },
		{ label: 'news', count: counts.news },
		{ label: 'Investing.com', count: counts.investing },
		{ label: 'Seeking Alpha', count: counts.seekingAlpha }
	];
	// sort.Slice is not stable; ties keep input order here.
	entries.sort((a, b) => b.count - a.count);
	return entries
		.filter((e) => e.count !== 0)
		.map((e) => `${e.count} from ${e.label}`)
		.join(', ');
}

function formatStatementPeriod(
	date: string,
	period?: string | null,
	fiscalYear?: string | null
): string {
	let label = goDate(date);
	if ((period ?? '').trim() !== '') label = period!.trim() + ', ' + label;
	else if ((fiscalYear ?? '').trim() !== '') label = fiscalYear!.trim() + ', ' + label;
	return label;
}

/** The last yearly statement. */
const ONE_YEAR = { limit: 1, period: 'annual' };

/**
 * The currency of a company's accounts: `profiled`, what its profile says, else what its
 * last balance sheet does. '' when neither names one. Never rejects.
 */
async function reportingCurrency(
	event: RequestEvent,
	symbol: string,
	profiled: string | undefined
): Promise<string> {
	if (profiled) return profiled;
	const { body } = await ask<S['BalanceSheetStatementResponse'][]>(
		event,
		`/v1/market/balance-sheet-statement/${enc(symbol)}`,
		ONE_YEAR
	);
	const named: unknown = body?.[0]?.reportedCurrency;
	return typeof named === 'string' ? named.trim() : '';
}

/** `profiled` is the currency the company's profile says its accounts are in. */
async function loadStatements(
	event: RequestEvent,
	symbol: string,
	profiled: string
): Promise<StatementsTabVM> {
	const s = enc(symbol);
	const stmt = emptyStatements();
	const answers = await Promise.all([
		ask<S['BalanceSheetStatementResponse'][]>(
			event,
			`/v1/market/balance-sheet-statement/${s}`,
			ONE_YEAR
		),
		ask<S['CashFlowStatementResponse'][]>(event, `/v1/market/cash-flow-statement/${s}`, ONE_YEAR),
		ask<S['RatiosResponse'][]>(event, `/v1/market/ratios/${s}`, ONE_YEAR)
	]);
	const [{ body: balance }, { body: cash }, { body: ratios }] = answers;
	const [balanceSheet, cashFlow, keyRatios] = answers.map((answer) => answer.trouble);
	stmt.troubles = { balanceSheet, cashFlow, ratios: keyRatios };

	const { locale } = event.locals;
	// For a row that names none.
	const reportsIn = profiled || balance?.[0]?.reportedCurrency || cash?.[0]?.reportedCurrency;
	const reported = (row: { reportedCurrency?: string }, value: number | null | undefined) =>
		optionalMoney(value, row.reportedCurrency || reportsIn, locale);
	if (balance && balance.length > 0) {
		const row = balance[0];
		stmt.balancePeriod = formatStatementPeriod(row.date, row.period, row.fiscalYear);
		stmt.balanceSheet = [
			{ label: 'Total assets', value: reported(row, row.totalAssets) },
			{ label: 'Total liabilities', value: reported(row, row.totalLiabilities) },
			{ label: 'Total equity', value: reported(row, row.totalEquity) },
			{ label: 'Cash & equivalents', value: reported(row, row.cashAndCashEquivalents) },
			{ label: 'Total debt', value: reported(row, row.totalDebt) },
			{ label: 'Net debt', value: reported(row, row.netDebt) }
		];
		stmt.hasData = true;
	}
	if (cash && cash.length > 0) {
		const row = cash[0];
		stmt.cashFlowPeriod = formatStatementPeriod(row.date, row.period, row.fiscalYear);
		stmt.cashFlow = [
			{
				label: 'Operating cash flow',
				value: reported(row, row.netCashProvidedByOperatingActivities)
			},
			{
				label: 'Investing cash flow',
				value: reported(row, row.netCashProvidedByInvestingActivities)
			},
			{
				label: 'Financing cash flow',
				value: reported(row, row.netCashProvidedByFinancingActivities)
			},
			{ label: 'Free cash flow', value: reported(row, row.freeCashFlow) },
			{ label: 'Net income', value: reported(row, row.netIncome) },
			{ label: 'CapEx', value: reported(row, row.capitalExpenditure) }
		];
		stmt.hasData = true;
	}
	if (ratios && ratios.length > 0) {
		const row = ratios[0];
		stmt.ratiosPeriod = formatStatementPeriod(row.date, row.period, row.fiscalYear);
		stmt.ratioRows = [
			{ label: 'P/E ratio', value: formatOptionalNumber(row.priceToEarningsRatio) },
			{ label: 'P/B ratio', value: formatOptionalNumber(row.priceToBookRatio) },
			{ label: 'Current ratio', value: formatOptionalNumber(row.currentRatio) },
			{ label: 'Debt / equity', value: formatOptionalNumber(row.debtToEquityRatio) },
			{ label: 'Gross margin', value: formatOptionalRatioPercent(row.grossProfitMargin) },
			{ label: 'Net margin', value: formatOptionalRatioPercent(row.netProfitMargin) },
			{ label: 'P/S ratio', value: formatOptionalNumber(row.priceToSalesRatio) },
			{ label: 'Dividend yield', value: formatOptionalRatioPercent(row.dividendYield) }
		];
		stmt.hasData = true;
	}
	if (!stmt.hasData) stmt.trouble = troubleIn(...answers);
	return stmt;
}

type ProjectionYear = {
	year: number;
	revenue: number;
	revenueGrowth: number;
	eps: number;
	sharePriceLow: number;
	sharePriceHigh: number;
};
type ProjectionScenario = { kind: string; years: ProjectionYear[] };

/**
 * The projections of a stock, for Valuation, which does not wait for them: the API
 * asks about the peers one after another first. `reports` is the currency of the
 * company's accounts, once the page has it. Never rejects.
 */
export function loadForecast(
	event: RequestEvent,
	symbol: string,
	reports: Promise<string>
): Promise<ForecastTabVM> {
	return part('forecast', emptyForecast(), async () => {
		const [{ body, trouble }, reportsIn] = await Promise.all([
			ask<S['StockInsightsResponse']>(
				event,
				`/v1/stocks/${enc(symbol)}/insights`,
				undefined,
				'insights',
				AbortSignal.timeout(PART_TIMEOUT_MS)
			),
			reports
		]);
		const scenarios = (body?.projectionScenarios ?? []) as unknown as ProjectionScenario[];
		if (scenarios.length === 0) return { ...emptyForecast(), trouble };
		return forecastTab(scenarios, workedOutIn(reportsIn), event.locals.locale);
	});
}

function forecastTab(
	scenarios: ProjectionScenario[],
	currency: string | null,
	locale: AppLocale
): ForecastTabVM {
	const base = scenarios.find((s) => String(s.kind) === 'base' && (s.years ?? []).length > 0);
	return {
		...emptyForecast(),
		hasData: true,
		scenarios: scenarios.map((scenario) => ({
			kind: labelTitle(String(scenario.kind)),
			years: (scenario.years ?? []).map((year) => ({
				year: String(year.year),
				revenue: compactMoney(year.revenue, currency, locale),
				revenueGrowth: formatSignedPercent(year.revenueGrowth * 100),
				eps: money(year.eps, currency, locale),
				priceRange: formatPriceRange(
					{ low: year.sharePriceLow, high: year.sharePriceHigh },
					currency,
					locale
				)
			}))
		})),
		chart: base
			? {
					labels: base.years.map((y) => String(y.year)),
					values: base.years.map((y) => (y.sharePriceLow + y.sharePriceHigh) / 2)
				}
			: null,
		currency
	};
}

async function loadCompare(
	event: RequestEvent,
	vm: DetailViewModel,
	rawPeer: string
): Promise<CompareTabVM> {
	let comparePeer = rawPeer.trim().toUpperCase();
	const { body: insights, trouble } = await ask<S['StockInsightsResponse']>(
		event,
		`/v1/stocks/${enc(vm.symbol)}/insights`,
		undefined,
		'insights'
	);
	const peers = insights?.peers ?? [];
	if (comparePeer === '' && peers.length > 0) comparePeer = peers[0].symbol.trim().toUpperCase();

	const tab: CompareTabVM = { ...emptyCompare(), trouble };
	if (trouble === 'refused') return tab;
	for (const peer of peers) {
		const sym = peer.symbol.trim().toUpperCase();
		tab.peers.push({ symbol: sym, companyName: peer.companyName, selected: sym === comparePeer });
	}
	tab.selectedPeer = comparePeer;
	if (comparePeer === '' || comparePeer === vm.symbol.toUpperCase()) return tab;

	const [{ body: rows, trouble: compared }, peerProfile] = await Promise.all([
		ask<S['StockAnalysisMetricsResponse'][]>(
			event,
			'/v1/market/compare',
			{ symbols: vm.symbol + ',' + comparePeer },
			'market compare'
		),
		get<S['CompanyProfileResponse']>(event, `/v1/market/profile/${enc(comparePeer)}`)
	]);
	if (!rows || rows.length === 0) return { ...tab, trouble: compared };
	const bySymbol = new Map(rows.map((r) => [r.symbol.toUpperCase(), r]));
	const primary =
		bySymbol.get(vm.symbol.toUpperCase()) ?? ({} as Partial<S['StockAnalysisMetricsResponse']>);
	const peer = bySymbol.get(comparePeer) ?? ({} as Partial<S['StockAnalysisMetricsResponse']>);

	const { locale } = event.locals;
	const primaryIn = priceCurrency(vm.symbol);
	const peerIn = priceCurrency(comparePeer);
	const dcf = async (symbol: string, value: number | null | undefined, profiled?: string) =>
		value == null
			? '-'
			: money(value, workedOutIn(await reportingCurrency(event, symbol, profiled)), locale);
	const [primaryDCF, peerDCF] = await Promise.all([
		dcf(vm.symbol, primary.dcfBasePrice, vm.currency),
		dcf(comparePeer, peer.dcfBasePrice, peerProfile?.currency)
	]);
	tab.hasData = true;
	tab.trouble = '';
	tab.rows = [
		{
			label: 'Price',
			primary: optionalMoney(primary.currentPrice, primaryIn, locale),
			peer: optionalMoney(peer.currentPrice, peerIn, locale)
		},
		{
			label: 'Market cap',
			primary: optionalCompactMoney(primary.marketCap, primaryIn, locale),
			peer: optionalCompactMoney(peer.marketCap, peerIn, locale)
		},
		{
			label: 'TTM P/E',
			primary: formatOptionalNumber(primary.ttmPE),
			peer: formatOptionalNumber(peer.ttmPE)
		},
		{
			label: 'Forward P/E',
			primary: formatOptionalNumber(primary.forwardPE),
			peer: formatOptionalNumber(peer.forwardPE)
		},
		{
			label: 'Gross margin',
			primary: formatOptionalRatioPercent(primary.grossMargin),
			peer: formatOptionalRatioPercent(peer.grossMargin)
		},
		{
			label: 'Net margin',
			primary: formatOptionalRatioPercent(primary.netMargin),
			peer: formatOptionalRatioPercent(peer.netMargin)
		},
		{
			label: 'TTM revenue growth',
			primary: formatOptionalRatioPercent(primary.ttmRevenueGrowth),
			peer: formatOptionalRatioPercent(peer.ttmRevenueGrowth)
		},
		{
			label: 'TTM EPS growth',
			primary: formatOptionalRatioPercent(primary.ttmEPSGrowth),
			peer: formatOptionalRatioPercent(peer.ttmEPSGrowth)
		},
		// Left out when there is a fair value for neither.
		...(primary.dcfBasePrice == null && peer.dcfBasePrice == null
			? []
			: [{ label: 'DCF base', primary: primaryDCF, peer: peerDCF }])
	];

	// loadComparePriceChart: only the primary symbol's recent closes, as %
	// change from the first (the peer argument was unused in Go).
	const bars = await get<S['StockHistory'][]>(
		event,
		'/v1/market/history',
		{ symbol: vm.symbol },
		'market history'
	);
	const recent = newestFirst(bars ?? []).slice(0, 14);
	const closes = recent.toReversed().map((b) => b.close);
	if (closes.length >= 2) {
		const base = closes[0];
		tab.chart = {
			labels: closes.map((_, i) => String(i)),
			values: closes.map((c) => (base !== 0 ? (c / base - 1) * 100 : 0))
		};
	}
	return tab;
}

async function loadNews(event: RequestEvent, symbol: string): Promise<NewsTabVM> {
	const { body, trouble } = await ask<{ title: string; date: string; url: string }[]>(
		event,
		'/v1/market/news',
		{ symbol, limit: 25 },
		'market news'
	);
	const articles = (body ?? []).map((a) => ({
		headline: (a.title ?? '').trim(),
		source: 'Market',
		symbol,
		date: goDate(a.date),
		dateISO: isoDate(a.date),
		url: (a.url ?? '').trim()
	}));
	return { hasData: articles.length > 0, trouble, articles };
}

async function loadVisualizer(
	event: RequestEvent,
	symbol: string,
	filing: string,
	reportsIn: string
): Promise<VisualizerVM> {
	const action = '/portfolio/' + symbol.toLowerCase() + '/earnings';
	try {
		return await loadEarningsVisualizerViewModel(event, symbol, filing, action, reportsIn);
	} catch (err) {
		console.warn('stock income statement could not be read', symbol, err);
		const error = `Could not load income statement data for ${symbol}.`;
		return { ...emptyVisualizer(), symbol, inputSymbol: symbol, action, error };
	}
}

/** `reports` is the currency of the company's accounts, '' when it is not known. */
async function loadEarnings(
	event: RequestEvent,
	symbol: string,
	reports: Promise<string>
): Promise<EarningsTabVM> {
	const [{ body, trouble }, reportsIn] = await Promise.all([
		ask<S['EarningsResponse'][]>(
			event,
			`/v1/market/earnings/${enc(symbol)}`,
			{ limit: 12 },
			'earnings'
		),
		reports
	]);
	if (!body) return { ...emptyEarnings(), trouble };
	const { locale } = event.locals;
	const revenue = (value: number | null | undefined) =>
		optionalCompactMoney(value, reportsIn, locale);
	const events = body;
	const sorted = [...events].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
	const streak = headlineEarningsStreak(sorted);
	const tab: EarningsTabVM = {
		...emptyEarnings(),
		streakHeadline: streak.headline,
		streakTone: streak.tone
	};
	for (const e of sorted) {
		const [verdict, verdictTone] = earningsRowVerdict(e.beatStreak, e.missStreak);
		tab.events.push({
			date: goDate(e.date),
			dateISO: isoDate(e.date),
			epsActual: formatOptionalNumber(e.epsActual),
			epsEstimated: formatOptionalNumber(e.epsEstimated),
			revenueActual: revenue(e.revenueActual),
			revenueEstimated: revenue(e.revenueEstimated),
			hasTranscript: e.hasTranscript,
			verdict,
			verdictTone,
			surprise: e.surprisePercent != null ? formatSignedPercent(e.surprisePercent) : ''
		});
	}
	tab.hasData = tab.events.length > 0;
	return tab;
}

async function loadStockOwnershipTab(event: RequestEvent, vm: DetailViewModel) {
	const tab = vm.ownership;
	await Promise.all([
		loadInsiderActivity(event, vm.symbol, insiderWindowTabDays, ownershipTabInsiderRows)
			.then((v) => (tab.insider = v))
			.catch((err) => console.warn('stock insider activity fetch failed', vm.symbol, err)),
		loadInstitutionalOwnership(event, vm.symbol, ownershipTabHolders)
			.then((v) => (tab.institutional = v))
			.catch((err) => console.warn('stock institutional ownership fetch failed', vm.symbol, err)),
		loadCongressTrades(event, vm.symbol, ownershipTabCongressRows)
			.then((v) => (tab.congress = v))
			.catch((err) => console.warn('stock congress trades fetch failed', vm.symbol, err))
	]);
	tab.hasData = tab.insider.present || tab.institutional.present || tab.congress.present;
}
