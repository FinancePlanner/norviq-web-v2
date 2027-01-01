import type { components } from '#lib/api/schema.js';
import type { RangeKey } from '#lib/ranges.js';
import type { PlanningGoalOverview } from '../goals/types.js';
import type { ActivityItemVM } from '../types.js';
import type { FocusInput, SetupStep } from './focus.js';

type S = components['schemas'];

/** What the Today loader fetched; every fetch that failed is null. */
export interface TodayRaw {
	portfolios: { id: string; name: string; baseCurrency?: string | null }[] | null;
	/** Unscoped, ?range=<PerfRange>. Its baseCurrency is a backend default and is never read. */
	performance: S['PortfolioPerformanceResponse'] | null;
	/** GET /v1/portfolio/summary?portfolioListId= for each portfolio (at most 10): the live total and the mixed subtotals. */
	summaries:
		| { baseCurrency: string; totalValue: number; dayChange?: number | null; unpriced?: string[] }[]
		| null;
	/** ?from=<first day of today's month>&to=<today>; only the summary of today's month is read. */
	reports: S['ReportsOverviewResponse'] | null;
	/** The month the plan's reports start again, when this month's are used up. */
	reportsBack?: string;
	budgetCurrency: string | null;
	goals: PlanningGoalOverview | null;
	alerts:
		| {
				id: string;
				scopeName: string;
				driftBasisPoints: number;
				thresholdBasisPoints: number;
				status: string;
		  }[]
		| null;
	/** Already filtered to held symbols by the loader. */
	earnings: { symbol: string; date: string }[] | null;
	heldSymbols: string[] | null;
	activities: S['UserActivityResponse'][] | null;
	/** D13: the first story/highlight text when it is 90 characters or fewer, else null. */
	brief: { headline: string | null } | null;
	/** null when the onboarding progress could not be read: setup is unknown, so no setup item. */
	guided: { cardVisible: boolean; done: SetupStep[]; order?: SetupStep[] } | null;
}

export interface HeroVM {
	label: string;
	/**
	 * The total is the live one, with the line ending at it; without it, the last
	 * point. 'ok' with `stale: true` has `points: []`. 'error' covers a failed
	 * portfolios or performance fetch, or a mixed account whose summaries failed;
	 * it may still carry the live total.
	 */
	state: 'ok' | 'empty' | 'sparse' | 'error' | 'mixed';
	total: { value: number; currency: string | null } | null;
	/** State 'mixed' only, sorted by currency. */
	subtotals: { value: number; currency: string }[];
	delta: { fraction: number; amount: number; basis: string } | null;
	points: { date: string; value: number }[];
	asOf: string | null;
	stale: boolean;
	chartSummary: string | null;
	/** Which holdings the live figure leaves out for want of a price; null when none. */
	note: string | null;
}

export interface SpendingVM {
	/** 'used-up': the plan has no more reports this month, and nothing failed. */
	state: 'ok' | 'no-budget' | 'used-up' | 'error';
	currency: string | null;
	spent: number;
	/** 0 when the person has nothing planned but something was spent, by them or together. */
	planned: number;
	remaining: number;
	daysLeft: number;
	dailyAllowance: number | null;
	/** 'yyyy-MM' of today. */
	month: string;
	/** State 'used-up' only: the sentence that says when the reports start again. */
	usedUp?: string;
}

export interface GoalsTileVM {
	state: 'ok' | 'empty' | 'error';
	active: number;
	behind: number;
	/** At most 3, behind first. `fraction` is percentComplete as the backend sends it, 0–1. */
	rows: { id: string; title: string; fraction: number; driftState: string }[];
}

export type ActivityRowVM = ActivityItemVM & { domainLabel: string };

/** One day of Recent activity: `day` is 'yyyy-MM-dd' (UTC), `label` is Today, Yesterday or the date. */
export interface ActivityGroupVM {
	day: string;
	label: string;
	rows: ActivityRowVM[];
}

/** Recent activity: 'error' is a failed fetch (retry), never shown as 'empty'. */
export interface ActivityVM {
	state: 'ok' | 'empty' | 'error';
	groups: ActivityGroupVM[];
}

export interface TodayViewModel {
	greeting: string;
	summary: string | null;
	range: RangeKey;
	hero: HeroVM;
	/** The client computes the focus items; the server never renders focus rows. */
	focusInput: FocusInput;
	spending: SpendingVM;
	goals: GoalsTileVM;
	activity: ActivityVM;
}
