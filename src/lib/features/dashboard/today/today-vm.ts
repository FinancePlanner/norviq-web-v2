// The Today screen's figures (DS 2.0 P4.1), pure so they are unit tested;
// load.server.ts feeds them. The portfolio series, change, basis, staleness
// and unpriced note reuse the helpers Holdings uses, so both show the same
// total and measure a change the same way. The currency is the account's
// (shared by its portfolios), never the unscoped performance baseCurrency,
// which is a backend default.

import type { T } from '#lib/i18n/index.js';
import { signedPercent, type AppLocale } from '#lib/money.js';
import type { RangeKey } from '#lib/ranges.js';
import { accountCurrency } from '#lib/features/portfolio/account-currency.js';
import { ownShare } from '#lib/features/money/expenses/own-share.js';
import { unpricedNote } from '#lib/features/portfolio/holdings/hero-vm.js';
import {
	basisIsDated,
	changeBasis,
	changeSummary,
	isStale,
	rangeChange,
	withLiveEnd,
	type PerfRange
} from '#lib/features/portfolio/holdings/change.js';
import { mapActivities } from '../activity/mappers.js';
import { groupActivity } from './activity-groups.js';
import type {
	ActivityVM,
	GoalsTileVM,
	HeroVM,
	SpendingVM,
	TodayRaw,
	TodayViewModel
} from './types.js';

export interface TodayOptions {
	range: RangeKey;
	/** 'yyyy-MM-dd', the UTC day of `now`: the day the recorded points are dated by. */
	today: string;
	now: Date;
	t: T;
	locale: AppLocale;
	/** Computed by the loader (greetingForTime + username); this module imports no .server code. */
	greeting: string;
}

/** D13: the brief clause is the first story or highlight, used only when it is short. */
export const BRIEF_HEADLINE_MAX = 90;

export function briefHeadline(
	items: { kind: string; text: string }[] | null | undefined
): string | null {
	const first = (items ?? []).find((i) => i.kind === 'story' || i.kind === 'highlight');
	const text = first?.text.trim() ?? '';
	return text !== '' && text.length <= BRIEF_HEADLINE_MAX ? text : null;
}

const code = (c: string | null | undefined) => (c ?? '').trim().toUpperCase();

/** The fields of a GET /v1/portfolios item (StockPlanShared.Portfolio) that decide whether it counts. */
export interface ListedPortfolio {
	id: string;
	name: string;
	baseCurrency?: string | null;
	ownerUserId?: string | null;
	mode?: string | null;
	archivedAt?: string | null;
}

/**
 * The portfolios Today's figures count: owned by the user, actual (not a
 * hypothetical clone) and not archived. The unscoped snapshot series covers
 * exactly these (backend ActualPortfolioListIDs: user_id, mode 'actual',
 * archived_at null), so the live total, the mixed subtotals and the account
 * currency count the same set. Shared-with-me portfolios are out: ownership
 * is ownerUserId, not currentUserRole, which a membership can also set to
 * "owner". Ids are compared case-insensitively (the backend upper-cases them).
 */
export function countedPortfolios<P extends ListedPortfolio>(
	items: readonly P[] | null | undefined,
	userId: string
): P[] {
	const me = code(userId);
	return (items ?? []).filter(
		(p) =>
			code(p.ownerUserId) === me && me !== '' && (p.mode ?? 'actual') === 'actual' && !p.archivedAt
	);
}

/**
 * D12: the live total, the sum of the per-portfolio summaries, with its change
 * from the previous close and the holdings it leaves out for want of a price. The
 * value is null unless the account currency is known and every summary is in it:
 * never a sum across currencies, never a 0 from dropped summaries.
 */
function liveFigure(raw: TodayRaw): {
	value: number | null;
	/** Null when there is no live total, or a summary lacks it. */
	dayChange: number | null;
	unpriced: string[];
} {
	const { currency } = accountCurrency(raw.portfolios);
	const unpriced = [...new Set((raw.summaries ?? []).flatMap((s) => s.unpriced ?? []).map(code))];
	const value =
		currency &&
		raw.summaries &&
		raw.summaries.length > 0 &&
		raw.summaries.every((s) => code(s.baseCurrency) === currency)
			? raw.summaries.reduce((sum, s) => sum + s.totalValue, 0)
			: null;
	const changes = (raw.summaries ?? []).map((s) => s.dayChange);
	const dayChange =
		value !== null && changes.every((c) => typeof c === 'number')
			? changes.reduce((sum, c) => sum + c, 0)
			: null;
	return { value, dayChange, unpriced };
}

function buildHero(raw: TodayRaw, o: TodayOptions): HeroVM {
	const hero: HeroVM = {
		label: o.t('Portfolio value'),
		state: 'ok',
		total: null,
		subtotals: [],
		delta: null,
		points: [],
		asOf: null,
		stale: false,
		chartSummary: null,
		note: null
	};
	if (raw.portfolios === null) return { ...hero, state: 'error' };

	const account = accountCurrency(raw.portfolios);
	const { value: live, unpriced } = liveFigure(raw);
	if (account.mixed) {
		hero.note = unpricedNote(unpriced, o.t);
		const byCurrency = new Map<string, number>();
		for (const s of raw.summaries ?? []) {
			const c = code(s.baseCurrency);
			if (c) byCurrency.set(c, (byCurrency.get(c) ?? 0) + s.totalValue);
		}
		// Without the live summaries there is nothing to show: retry.
		hero.state = raw.summaries === null ? 'error' : 'mixed';
		hero.subtotals = [...byCurrency]
			.map(([currency, value]) => ({ value, currency }))
			.sort((a, b) => (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0));
		return hero;
	}

	const liveTotal = live === null ? null : { value: live, currency: account.currency };
	// Only the live figure leaves unpriced holdings out; the recorded ones count them.
	if (liveTotal) hero.note = unpricedNote(unpriced, o.t);

	const points = [...(raw.performance?.points ?? [])].sort((a, b) =>
		a.date < b.date ? -1 : a.date > b.date ? 1 : 0
	);
	if (points.length === 0) {
		// A failed fetch (null) is an error to retry; a successful empty series is 'empty'.
		hero.state = raw.performance === null ? 'error' : 'empty';
		hero.total = liveTotal;
		hero.asOf = liveTotal ? o.today : null;
		return hero;
	}

	const last = points[points.length - 1];
	if (isStale(last.date, o.now)) {
		hero.stale = true;
		hero.state = points.length < 3 ? 'sparse' : 'ok';
		hero.total = liveTotal ?? { value: last.value, currency: account.currency };
		hero.asOf = liveTotal ? o.today : last.date;
		return hero;
	}

	hero.total = liveTotal ?? { value: last.value, currency: account.currency };
	hero.asOf = liveTotal ? o.today : last.date;
	// With a holding unpriced, the live value leaves out what the recorded days
	// counted: ending the line on it would read as a loss.
	const comparable = live === null || unpriced.length === 0;
	const line = live !== null && comparable ? withLiveEnd(points, live, o.today) : points;
	hero.points = line.map((p) => ({ date: p.date, value: p.value }));
	hero.state = line.length < 3 ? 'sparse' : 'ok';
	const change = comparable ? rangeChange(line) : null;
	if (!change) {
		// The chart still needs a name, one that says nothing about a change.
		hero.chartSummary = o.t('Portfolio performance');
		return hero;
	}
	const range = o.range as PerfRange;
	const basis = changeBasis(range, change.fromDate, o.now, o.t, o.locale);
	hero.delta = { fraction: change.fraction, amount: change.absolute, basis };
	hero.chartSummary = changeSummary(
		change.fraction,
		basis,
		basisIsDated(range, change.fromDate, o.now),
		o.t,
		o.locale
	);
	return hero;
}

function daysInMonth(date: string): number {
	const [y, m] = date.split('-').map(Number);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function buildSpending(raw: TodayRaw, o: TodayOptions): SpendingVM {
	const month = o.today.slice(0, 7);
	const vm: SpendingVM = {
		state: 'no-budget',
		currency: raw.budgetCurrency,
		spent: 0,
		planned: 0,
		remaining: 0,
		daysLeft: daysInMonth(o.today) - Number(o.today.slice(8, 10)) + 1,
		dailyAllowance: null,
		month
	};
	if (raw.reportsBack)
		return {
			...vm,
			state: 'used-up',
			// Budget's own words.
			usedUp: o.t(
				'The free plan’s reports for this month are used up, and what comes from them is missing here. They start again on the 1st of %@.',
				raw.reportsBack
			)
		};
	if (!raw.reports) return { ...vm, state: 'error' };
	// Only today's month: on the 1st, last month's figures are never shown.
	const inFull = raw.reports.monthlySummaries?.find((m) => m.monthStart.slice(0, 7) === month);
	// A budget can be there without a share of this person in it.
	if (!inFull || (inFull.planned === 0 && inFull.actual === 0)) return vm;
	const [[summary]] = ownShare([inFull]);
	vm.state = 'ok';
	vm.planned = summary.planned;
	vm.spent = summary.actual;
	vm.remaining = summary.planned - summary.actual;
	vm.dailyAllowance = vm.remaining > 0 ? vm.remaining / vm.daysLeft : null;
	return vm;
}

const GOAL_ROWS = 3;

function buildGoals(raw: TodayRaw): GoalsTileVM {
	if (!raw.goals) return { state: 'error', active: 0, behind: 0, rows: [] };
	const items = raw.goals.items ?? [];
	if (items.length === 0)
		return { state: 'empty', active: raw.goals.activeGoalCount ?? 0, behind: 0, rows: [] };
	const rows = items.map((i) => ({
		id: i.id,
		title: i.goal.name,
		fraction: i.progress.percentComplete,
		driftState: i.progress.driftState
	}));
	const behind = rows.filter((r) => r.driftState === 'behind');
	return {
		state: 'ok',
		active: raw.goals.activeGoalCount ?? items.length,
		behind: behind.length,
		rows: [...behind, ...rows.filter((r) => r.driftState !== 'behind')].slice(0, GOAL_ROWS)
	};
}

/**
 * Today's change as a fraction, or null for no sentence. Beside a live total it
 * comes from the same live prices, against the previous close: a recorded day is
 * written near the open, so measuring from one can span two sessions. Without a
 * live total it is the backend's own day change.
 */
function dayFraction(raw: TodayRaw, hero: HeroVM, o: TodayOptions): number | null {
	const day = raw.performance?.changes?.day;
	if (day?.toDate !== o.today || hero.state === 'mixed' || hero.state === 'error' || hero.stale)
		return null;
	const live = liveFigure(raw);
	if (live.value === null) return day.percent;
	// The same rule as the hero: an unpriced holding would read as a loss.
	if (live.unpriced.length > 0 || live.dayChange === null) return null;
	const previous = live.value - live.dayChange;
	return previous > 0 ? live.dayChange / previous : null;
}

function buildSummary(raw: TodayRaw, hero: HeroVM, o: TodayOptions): string | null {
	const parts: string[] = [];
	const fraction = dayFraction(raw, hero, o);
	if (fraction !== null) {
		const abs = Math.abs(fraction);
		if (Math.round(abs * 1000) === 0) parts.push(o.t('Your portfolio was flat today.'));
		else {
			const pct = signedPercent(abs, o.locale).replace(/^\+/, '');
			parts.push(
				fraction > 0
					? o.t('Your portfolio rose %@ today.', pct)
					: o.t('Your portfolio fell %@ today.', pct)
			);
		}
	}
	if (raw.brief?.headline) {
		const h = raw.brief.headline.trim();
		parts.push(/[.!?]$/.test(h) ? h : `${h}.`);
	}
	return parts.length > 0 ? parts.join(' ') : null;
}

function buildActivity(raw: TodayRaw, currency: string | null, o: TodayOptions): ActivityVM {
	if (raw.activities === null) return { state: 'error', groups: [] };
	if (raw.activities.length === 0) return { state: 'empty', groups: [] };
	const rows = mapActivities(raw.activities, {
		currency,
		spendCurrency: raw.budgetCurrency,
		locale: o.locale,
		now: o.now
	});
	return { state: 'ok', groups: groupActivity(raw.activities, rows, o.today, o.t, o.locale) };
}

export function buildTodayViewModel(raw: TodayRaw, o: TodayOptions): TodayViewModel {
	const hero = buildHero(raw, o);
	const spending = buildSpending(raw, o);
	const goals = buildGoals(raw);
	const account = accountCurrency(raw.portfolios);
	const heldSymbols = [
		...new Set((raw.heldSymbols ?? []).map((s) => s.trim().toUpperCase()))
	].filter(Boolean);

	return {
		greeting: o.greeting,
		summary: buildSummary(raw, hero, o),
		range: o.range,
		hero,
		focusInput: {
			budget: spending.state === 'ok' ? { spent: spending.spent, planned: spending.planned } : null,
			goals: (raw.goals?.items ?? []).map((i) => ({
				id: i.id,
				title: i.goal.name,
				driftState: i.progress.driftState
			})),
			alerts: raw.alerts ?? [],
			earnings: raw.earnings ?? [],
			heldSymbols,
			setup: raw.guided
		},
		spending,
		goals,
		activity: buildActivity(raw, account.currency, o)
	};
}
