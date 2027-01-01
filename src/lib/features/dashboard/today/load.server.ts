// The Today loader (DS 2.0 P4.1). The Worker is on the Cloudflare Free plan,
// so the page makes few subrequests. For an account with N counted portfolios
// (at most 10 are summarised, D12) the count is 11 + N, so 19 for 8:
//
//   1 portfolios                 6 financial-goals/overview   11 onboarding progress
//   1 performance                7 rebalancing/alerts         +N per-portfolio summaries
//   1 reports/overview           8 earnings-calendar
//   1 budget snapshot            9 stocks (held symbols)
//   1 activities                10 market brief (cached per isolate, so often 0)
//
// Every fetch is independent; a failure is null and only that section degrades.
// Only owned, actual, unarchived portfolios count (countedPortfolios), the set
// the unscoped snapshot series covers. The earnings calendar covers the whole
// market, so it is filtered to held symbols here and never reaches the page.

import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { PORTFOLIO_RANGES, parseRange } from '#lib/ranges.js';
import type { CardVM } from '#lib/features/auth-onboarding/guided-start/guide.js';
import { STEPS } from '#lib/features/auth-onboarding/guided-start/guide.js';
import { guidedCardVM } from '#lib/features/auth-onboarding/guided-start/guided.server.js';
import {
	getOnboardingProgress,
	type OnboardingProgress
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';
import { loadBudgetCurrency } from '../budget-currency.server.js';
import { reportsBack, reportsUsedUp } from '#lib/features/money/expenses/reports-limit.server.js';
import { apiJSON } from '#lib/server/api.js';
import { getJSON } from '../fetch.server.js';
import type { PlanningGoalOverview } from '../goals/types.js';
import type { PortfolioSummary } from '#lib/features/portfolio/holdings/hero-vm.js';
import { loadMarketBriefCard } from '../market-brief/load.server.js';
import { isoDate } from '../shared.js';
import { greetingForTime } from '../command-center/load.server.js';
import {
	briefHeadline,
	buildTodayViewModel,
	countedPortfolios,
	type ListedPortfolio
} from './today-vm.js';
import type { TodayRaw, TodayViewModel } from './types.js';

type S = components['schemas'];

const MAX_SUMMARIES = 10;
const EARNINGS_DAYS = 7;
const ACTIVITY_LIMIT = 5;
const STOCK_LIMIT = 200;

async function loadBrief(event: RequestEvent): Promise<TodayRaw['brief']> {
	try {
		const vm = await loadMarketBriefCard(event, '/dashboard', { slot: '', date: '' });
		if (!vm) return null;
		const first = [...vm.stories, ...vm.notes].find(
			(i) => i.kind === 'story' || i.kind === 'highlight'
		);
		return { headline: briefHeadline(first ? [first] : []) };
	} catch {
		return null;
	}
}

/** The guided card and the progress it was built from; progress is null when its read failed. */
export interface TodayGuided {
	progress: OnboardingProgress | null;
	card: CardVM;
}

/** One /v1/onboarding read feeds both the guided card and the setup focus rule. */
export async function loadTodayGuided(event: RequestEvent): Promise<TodayGuided> {
	const progress = await getOnboardingProgress(event);
	return { progress, card: await guidedCardVM(event, progress) };
}

// A failed progress read hides the card (guidedCardVM) and makes setup unknown:
// null, so no setup item nags an established user whose read timed out.
async function loadGuided(guided: Promise<TodayGuided>): Promise<TodayRaw['guided']> {
	try {
		const { progress, card } = await guided;
		if (!progress) return null;
		return {
			cardVisible: card.visible,
			done: STEPS.filter((s) => card.progress.done[s]),
			order: card.progress.steps
		};
	} catch {
		return null;
	}
}

/** A month without reports left on the plan is not a failure: the tile says when they are back. */
async function loadReports(
	event: RequestEvent,
	query: { from: string; to: string },
	now: Date
): Promise<Pick<TodayRaw, 'reports' | 'reportsBack'>> {
	try {
		return {
			reports: await apiJSON<S['ReportsOverviewResponse']>(
				event,
				'GET',
				'/v1/reports/overview',
				undefined,
				{ query }
			)
		};
	} catch (err) {
		console.warn('reports overview fetch failed', err);
		return { reports: null, reportsBack: reportsUsedUp(err) ? reportsBack(now) : '' };
	}
}

export async function loadTodayViewModel(
	event: RequestEvent,
	now = new Date(),
	guided: Promise<TodayGuided> = loadTodayGuided(event)
): Promise<TodayViewModel> {
	const { locale, t } = event.locals;
	const today = isoDate(now);
	const range = parseRange(event.url.searchParams.get('range'), PORTFOLIO_RANGES, '1M');
	const monthStart = `${today.slice(0, 7)}-01`;
	const weekEnd = isoDate(new Date(now.getTime() + EARNINGS_DAYS * 86_400_000));

	const userId = event.locals.session.auth?.userId ?? '';
	// GET /v1/portfolios answers { items } (PortfolioPage), never a bare array.
	const portfoliosP = getJSON<{ items?: ListedPortfolio[] | null }>(event, '/v1/portfolios').then(
		(p) => (Array.isArray(p.data?.items) ? countedPortfolios(p.data.items, userId) : null)
	);
	const summariesP = portfoliosP.then(async (list) => {
		if (!list || list.length === 0 || list.length > MAX_SUMMARIES) return null;
		const all = await Promise.all(
			list.map((x) =>
				getJSON<PortfolioSummary>(event, '/v1/portfolio/summary', {
					portfolioListId: x.id
				})
			)
		);
		const ok = all.flatMap(({ data }) =>
			data
				? [
						{
							baseCurrency: data.baseCurrency,
							totalValue: data.totalValue,
							dayChange: data.dayChange,
							unpriced: data.unpriced
						}
					]
				: []
		);
		// A failed summary would make the live total or a subtotal silently too low.
		return ok.length === all.length ? ok : null;
	});
	const stocksP = getJSON<{ symbol: string }[]>(event, '/v1/stocks', { limit: STOCK_LIMIT });

	const [
		portfolios,
		performance,
		summaries,
		reports,
		budgetCurrency,
		goals,
		alerts,
		stocks,
		earningsAll,
		activities,
		brief,
		guidedState
	] = await Promise.all([
		portfoliosP,
		getJSON<S['PortfolioPerformanceResponse']>(event, '/v1/portfolio/performance', { range }),
		summariesP,
		loadReports(event, { from: monthStart, to: today }, now),
		loadBudgetCurrency(event, now),
		getJSON<PlanningGoalOverview>(event, '/v1/financial-goals/overview'),
		getJSON<NonNullable<TodayRaw['alerts']>>(event, '/v1/rebalancing/alerts'),
		stocksP,
		getJSON<{ symbol: string; date: string }[]>(event, '/v1/market/earnings-calendar', {
			from: today,
			to: weekEnd
		}),
		getJSON<S['UserActivityResponse'][]>(event, '/v1/activities', { limit: ACTIVITY_LIMIT }),
		loadBrief(event),
		loadGuided(guided)
	]);

	const heldSymbols = stocks.data ? stocks.data.map((s) => s.symbol) : null;
	const held = new Set((heldSymbols ?? []).map((s) => s.trim().toUpperCase()));
	const earnings = earningsAll.data
		? earningsAll.data
				.filter((e) => held.has(e.symbol.trim().toUpperCase()))
				.map((e) => ({ symbol: e.symbol, date: e.date.slice(0, 10) }))
		: null;

	const raw: TodayRaw = {
		portfolios,
		performance: performance.data,
		summaries,
		...reports,
		budgetCurrency,
		goals: goals.data,
		alerts: alerts.data,
		earnings,
		heldSymbols,
		activities: activities.data,
		brief,
		guided: guidedState
	};
	const username = event.locals.session.auth?.username ?? '';
	return buildTodayViewModel(raw, {
		range,
		today,
		now,
		t,
		locale,
		greeting: username ? `${greetingForTime(now)}, ${username}.` : greetingForTime(now)
	});
}
