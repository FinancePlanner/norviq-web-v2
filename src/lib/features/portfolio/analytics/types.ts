// View models for the portfolio analytics pages (pages/portfolio/viewmodel.go):
// allocation, sector gains, earnings, dividends, news. Field names are the Go
// names, camelCased.

import type { VisualizerVM } from '../earningsviz/types.js';

/** One row of the allocation table: a position, a sector, or cash. */
export interface WeightRowVM {
	label: string;
	/** Where the row leads; '' for cash and sectors. */
	href: string;
	/** A position's sector; '' when there is none to show. */
	sector: string;
	value: string;
	/** "—" when the holding has no exchange rate, and so no weight. */
	percent: string;
	weight: number;
	/** Above the concentration limit for one position or one sector. */
	over: boolean;
}

export interface PortfolioListRowVM {
	id: string;
	name: string;
	isDefault: boolean;
	canDelete: boolean;
	positionCount: string;
	totalValue: string;
	holdingsURL: string;
}

export interface AllocationViewModel {
	/** '' when the summary could not be loaded. */
	totalValue: string;
	currency: string | null;
	/** Unrealized gain against cost; null when nothing was paid. */
	gain: { fraction: number; amount: number } | null;
	positionCount: number;
	positions: WeightRowVM[];
	/** The three largest positions together, when that reaches the limit; else ''. */
	topThree: string;
	sectors: WeightRowVM[];
	portfolioLists: PortfolioListRowVM[];
	loadError: boolean;
}

/** ListFormVM (create/rename portfolio list modal). */
export interface ListFormVM {
	listID: string;
	name: string;
	isEdit: boolean;
	isDefault: boolean;
	canDelete: boolean;
	error: string;
}

export interface SectorGainsRowVM {
	sector: string;
	marketValue: string;
	costBasis: string;
	unrealizedPnl: string;
	unrealizedPnlPercent: string;
	weightPercent: string;
	positive: boolean;
}

export interface SectorGainsViewModel {
	subtitle: string;
	totalUnrealizedPnl: string;
	/** -1, 0 or 1: the colour of the total. The text carries a typographic minus. */
	totalSign: number;
	totalMarketValue: string;
	rows: SectorGainsRowVM[];
	chart: { labels: string[]; values: number[] } | null;
	hasData: boolean;
	loadError: boolean;
}

export interface EarningsDayVM {
	day: number;
	inMonth: boolean;
	hasEvents: boolean;
	isToday: boolean;
	eventCount: number;
	symbols: string[];
}

export interface EarningsEventVM {
	symbol: string;
	date: string;
	epsEstimate: string;
	hasPortfolio: boolean;
	detailURL: string;
}

export interface EarningsViewModel {
	monthLabel: string;
	calendarDays: EarningsDayVM[];
	upcoming: EarningsEventVM[];
	loadError: boolean;
	visualizer: VisualizerVM;
}

export interface DividendProjectedItemVM {
	symbol: string;
	exDividendDate: string;
	paymentDate: string;
	amountPerShare: string;
	projectedTotal: string;
}

export interface DividendsViewModel {
	/** False: the server has no dividend source, so there is no figure to show. */
	available: boolean;
	annualProjectedIncome: string;
	upcoming: DividendProjectedItemVM[];
	monthlyChart: { labels: string[]; values: number[] } | null;
	/** The account currency the figures and the chart print in; null when unknown. */
	currency: string | null;
	loadError: boolean;
}

export interface NewsArticleVM {
	id: string;
	headline: string;
	source: string;
	symbol: string;
	timeAgo: string;
	url: string;
	summary: string;
	relationship: string;
	eventType: string;
	severity: string;
	whyItMatters: string;
	exposure: string;
	thesisImpact: string;
	isThesisWatch: boolean;
	isRead: boolean;
	/** Saved articles only: the edit form's values (loadNewsArticleFormVM). */
	form?: NewsArticleFormVM;
}

export interface NewsArticleFormVM {
	articleID: string;
	isEdit: boolean;
	symbol: string;
	headline: string;
	source: string;
	url: string;
	summary: string;
	publishedAt: string;
	error: string;
}

export interface NewsViewModel {
	articles: NewsArticleVM[];
	filter: string;
	loadError: boolean;
	isPro: boolean;
}

export const emptyNewsArticleForm = (): NewsArticleFormVM => ({
	articleID: '',
	isEdit: false,
	symbol: '',
	headline: '',
	source: '',
	url: '',
	summary: '',
	publishedAt: '',
	error: ''
});

export const emptyListForm = (): ListFormVM => ({
	listID: '',
	name: '',
	isEdit: false,
	isDefault: false,
	canDelete: false,
	error: ''
});
