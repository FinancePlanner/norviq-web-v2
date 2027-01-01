// pages/stock/viewmodel.go — DetailViewModel and the tab view models this
// folder renders. analysis/ and builder/ carry their own.

import type { CadenceTabVM } from './cadence/types.js';
import type { SentimentBadgeVM } from '#lib/components/norviq/sentiment.js';
import type {
	CongressVM,
	InsiderVM,
	InstitutionalVM,
	TechnicalsVM
} from '#lib/components/norviq/market-signals.js';
import type { VisualizerVM } from '#lib/features/portfolio/earningsviz/index.js';
import type { AnalysisTabVM } from './analysis/types.js';
import type { ChartBuilderTabVM } from './builder/types.js';
import type { ChangeVM } from './figures.js';
import type { ConsensusVM, StatementRowVM } from './types.js';

/**
 * Why a part of a tab has nothing to show: the API refused it to this account, or it
 * did not load. '' when it loaded, with something in it or not.
 */
export type Trouble = '' | 'refused' | 'failed';

export interface TargetRowVM {
	scenario: string;
	targetPrice: string;
	/** The target as a number, in the currency of the stock's price. */
	price: number;
	targetDate: string;
}

export interface BasicFinancialsVM {
	hasData: boolean;
	error: string;
	metrics: StatementRowVM[];
	/** The provider's 52-week range, for a page that has no price series to read it from. */
	yearRange: { low: number; high: number; currency: string | null } | null;
}

export interface StatementsTabVM {
	hasData: boolean;
	/** Of all three, when none of them loaded. */
	trouble: Trouble;
	/** Of each on its own, beside those that did. */
	troubles: { balanceSheet: Trouble; cashFlow: Trouble; ratios: Trouble };
	balanceSheet: StatementRowVM[];
	cashFlow: StatementRowVM[];
	ratioRows: StatementRowVM[];
	balancePeriod: string;
	cashFlowPeriod: string;
	ratiosPeriod: string;
}

export interface ForecastYearVM {
	year: string;
	revenue: string;
	revenueGrowth: string;
	eps: string;
	priceRange: string;
}

export interface ForecastScenarioVM {
	kind: string;
	years: ForecastYearVM[];
}

export interface ForecastTabVM {
	hasData: boolean;
	trouble: Trouble;
	scenarios: ForecastScenarioVM[];
	/** WealthLine("stock-forecast-chart") inputs; null when Go had no chart. */
	chart: { labels: string[]; values: number[] } | null;
	/** The currency of the projected share prices; null when it is not known. */
	currency: string | null;
}

export interface ComparePeerVM {
	symbol: string;
	companyName: string;
	selected: boolean;
}

export interface CompareMetricVM {
	label: string;
	primary: string;
	peer: string;
}

export interface CompareTabVM {
	hasData: boolean;
	trouble: Trouble;
	peers: ComparePeerVM[];
	selectedPeer: string;
	rows: CompareMetricVM[];
	/** WealthLine("stock-compare-chart") inputs; null when Go had no chart. */
	chart: { labels: string[]; values: number[] } | null;
}

export interface NewsArticleVM {
	headline: string;
	source: string;
	symbol: string;
	date: string;
	dateISO: string;
	url: string;
}

export interface NewsTabVM {
	hasData: boolean;
	trouble: Trouble;
	articles: NewsArticleVM[];
}

export interface SentimentThemeVM {
	label: string;
	stance: string;
	stanceCSS: string;
	evidence: string;
}

export interface SentimentPostVM {
	author: string;
	handle: string;
	text: string;
	url: string;
	sentimentLabel: string;
}

export interface SentimentTabVM {
	hasData: boolean;
	trouble: Trouble;
	symbol: string;
	aggregateLabel: string;
	postCount: number;
	posts: SentimentPostVM[];
	badge: SentimentBadgeVM;
	hasDaily: boolean;
	asOf: string;
	sourceLabel: string;
	themes: SentimentThemeVM[];
	summary: string;
	/** The days (YYYY-MM-DD) and scores of the line; null when there are too few. */
	history: { date: string; score: number }[] | null;
}

export interface EarningsEventVM {
	date: string;
	dateISO: string;
	epsActual: string;
	epsEstimated: string;
	revenueActual: string;
	revenueEstimated: string;
	surprise: string;
	verdict: string;
	verdictTone: string;
	hasTranscript: boolean;
}

export interface EarningsTabVM {
	hasData: boolean;
	trouble: Trouble;
	error: string;
	streakHeadline: string;
	streakTone: string;
	events: EarningsEventVM[];
}

export interface OwnershipTabVM {
	hasData: boolean;
	trouble: Trouble;
	insider: InsiderVM;
	institutional: InstitutionalVM;
	congress: CongressVM;
}

export interface DetailViewModel {
	symbol: string;
	activeTab: string;
	hasLoadError: boolean;
	errorMessage: string;

	/** The portfolio the address names, lower-case; '' for the default one. */
	portfolio: string;
	/** The API did not say whether the stock is held: `hasPosition` is then false. */
	holdingUnknown: boolean;
	positionID: string;
	hasPosition: boolean;
	isPro: boolean;
	/** The billing request failed: `isPro` is false, but nothing may be shown as locked. */
	billingUnknown: boolean;

	companyName: string;
	/** An https address, or '' for the initial. */
	logo: string;
	symbolInitial: string;

	currentPrice: string;
	/** The price behind `currentPrice`; null when unknown. */
	price: number | null;
	positionValue: string;
	/** Value less cost; null when either is unknown or they are in two currencies. */
	positionGain: ChangeVM | null;
	costBasis: string;

	return3M: string;
	return3MClass: string;
	return6M: string;
	return6MClass: string;
	returnYTD: string;
	returnYTDClass: string;
	return1Y: string;
	return1YClass: string;

	shares: string;
	buyPrice: string;
	/** The purchase: the price in the major unit of the currency it was paid in, and the day. */
	boughtAt: { price: number; currency: string; date: string } | null;
	buyDate: string;
	category: string;
	notes: string;

	hasProfile: boolean;
	exchange: string;
	industry: string;
	country: string;
	ipo: string;
	currency: string;
	estimateCurrency: string;
	marketCap: string;
	sharesOutstanding: string;
	website: string;

	hasValuation: boolean;
	bearRange: string;
	baseRange: string;
	bullRange: string;
	valuationRationale: string;
	valuationTargetDate: string;

	targets: TargetRowVM[];
	consensus: ConsensusVM;
	basicFinancials: BasicFinancialsVM;
	chartBuilder: ChartBuilderTabVM;
	statements: StatementsTabVM;
	analysis: AnalysisTabVM;
	compare: CompareTabVM;
	news: NewsTabVM;
	cadence: CadenceTabVM;
	earnings: EarningsTabVM;
	earningsVisualizer: VisualizerVM | null;
	ownership: OwnershipTabVM;
	technicals: TechnicalsVM;
}

export interface QuoteVM {
	symbol: string;
	hasPosition: boolean;
	currentPrice: string;
	price: number | null;
	/** From the previous close; null when the quote has none. */
	dayChange: ChangeVM | null;
	positionValue: string;
	positionGain: ChangeVM | null;
	/** What the day change makes of the holding. */
	positionToday: ChangeVM | null;
	/** The holding's share count as the page prints it; '' when the stock is not held. */
	shares: string;
	costBasis: string;
}

export interface PressureBarVM {
	date: string;
	relative: number;
	heightPct: number;
}

export interface PressureTradeVM {
	name: string;
	role: string;
	side: string;
	shares: number;
	date: string;
}

export interface PressureInsiderVM {
	windowDays: number;
	buys: number;
	sells: number;
	netShares: number;
	netSelling: boolean;
	notable: PressureTradeVM[];
}

export interface PressureVM {
	symbol: string;
	temperature: number;
	label: string;
	relative: number;
	todayVolume: number;
	avgVolume: number;
	history: PressureBarVM[];
	insider: PressureInsiderVM | null;
	asOf: string;
}

export interface TerminalCardVM {
	symbol: string;
	unavailable: boolean;
	hasScenario: boolean;
	terminalSharePrice: string;
	sharesNeeded: string;
	progressLabel: string;
	progressPct: number;
	scenarioError: string;
	addHref: string;
}

export interface TranscriptViewModel {
	symbol: string;
	date: string;
	quarter: string;
	content: string;
	error: string;
}

export interface ValuationFormVM {
	symbol: string;
	exists: boolean;
	bearLow: string;
	bearHigh: string;
	baseLow: string;
	baseHigh: string;
	bullLow: string;
	bullHigh: string;
	rationale: string;
	targetDate: string;
}

/** What GET and POST valuation/edit answer (the htmx swap / HX-Redirect). */
export type ValuationResult =
	| { panel: 'form'; vm: ValuationFormVM }
	| { panel: 'error'; message: string }
	| { redirect: string };
