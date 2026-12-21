// The DS 2.0 Today focus rules. The contract is the shared fixture
// docs/design-system-fixtures/focus.json; copy is the UI's concern, not pinned here.

export type FocusKind = 'budget' | 'goals' | 'rebalance' | 'earnings' | 'setup';
export type SetupStep = 'add_holding' | 'set_budget' | 'set_goal';

export interface FocusInput {
	budget: { spent: number; planned: number } | null;
	goals: { id: string; title: string; driftState: string }[];
	alerts: {
		id: string;
		scopeName: string;
		driftBasisPoints: number;
		thresholdBasisPoints: number;
		status: string;
	}[];
	earnings: { symbol: string; date: string }[];
	heldSymbols: string[];
	/**
	 * null when the onboarding progress is unknown (its read failed): no setup item.
	 * order is the guided card's step order (the server's guidedStartOrder); absent, the default.
	 */
	setup: { cardVisible: boolean; done: SetupStep[]; order?: SetupStep[] } | null;
}

export type FocusItem =
	| {
			kind: 'budget';
			key: string;
			params: {
				state: 'near' | 'over';
				month: string;
				spent: number;
				planned: number;
				remaining: number;
				daysLeft: number;
			};
	  }
	| { kind: 'goals'; key: string; params: { count: number; goalId: string; title: string } }
	| {
			kind: 'rebalance';
			key: string;
			params: {
				alertId: string;
				scopeName: string;
				driftBasisPoints: number;
				thresholdBasisPoints: number;
			};
	  }
	| { kind: 'earnings'; key: string; params: { symbols: string[]; date: string } }
	| { kind: 'setup'; key: string; params: { step: SetupStep } };

const MAX_ITEMS = 3;
const EARNINGS_WINDOW_DAYS = 7;
const SETUP_ORDER: SetupStep[] = ['add_holding', 'set_budget', 'set_goal'];

function parseDate(date: string): number {
	const [y, m, d] = date.split('-').map(Number);
	return Date.UTC(y, m - 1, d);
}

function addDays(date: string, days: number): string {
	return new Date(parseDate(date) + days * 86_400_000).toISOString().slice(0, 10);
}

function daysInMonth(date: string): number {
	const [y, m] = date.split('-').map(Number);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function budgetItem(input: FocusInput, today: string): FocusItem | null {
	const b = input.budget;
	if (!b || !(b.planned > 0)) return null;
	const state = b.spent >= b.planned ? 'over' : b.spent >= 0.9 * b.planned ? 'near' : null;
	if (!state) return null;
	const month = today.slice(0, 7);
	return {
		kind: 'budget',
		key: `budget:${month}:${state}`,
		params: {
			state,
			month,
			spent: b.spent,
			planned: b.planned,
			remaining: b.planned - b.spent,
			daysLeft: daysInMonth(today) - Number(today.slice(8, 10)) + 1
		}
	};
}

function goalsItem(input: FocusInput): FocusItem | null {
	const behind = input.goals.filter((g) => g.driftState === 'behind');
	if (behind.length === 0) return null;
	const ids = behind.map((g) => g.id).sort(cmp);
	return {
		kind: 'goals',
		key: `goals-behind:${ids.join(',')}`,
		params: { count: behind.length, goalId: behind[0].id, title: behind[0].title }
	};
}

function rebalanceItem(input: FocusInput): FocusItem | null {
	let best: FocusInput['alerts'][number] | null = null;
	for (const a of input.alerts) {
		if (a.status !== 'open') continue;
		if (!best || Math.abs(a.driftBasisPoints) > Math.abs(best.driftBasisPoints)) best = a;
	}
	if (!best) return null;
	return {
		kind: 'rebalance',
		key: `rebalance:${best.id}`,
		params: {
			alertId: best.id,
			scopeName: best.scopeName,
			driftBasisPoints: best.driftBasisPoints,
			thresholdBasisPoints: best.thresholdBasisPoints
		}
	};
}

function earningsItem(input: FocusInput, today: string): FocusItem | null {
	const held = new Set(input.heldSymbols.map((s) => s.toUpperCase()));
	const end = addDays(today, EARNINGS_WINDOW_DAYS);
	const hits = input.earnings
		.map((e) => ({ symbol: e.symbol.toUpperCase(), date: e.date }))
		.filter((e) => held.has(e.symbol) && e.date >= today && e.date <= end)
		.sort((a, b) => cmp(a.date, b.date) || cmp(a.symbol, b.symbol));
	if (hits.length === 0) return null;
	const symbols = [...new Set(hits.map((e) => e.symbol))];
	const date = hits[0].date;
	return {
		kind: 'earnings',
		key: `earnings:${date}:${[...symbols].sort(cmp).join(',')}`,
		params: { symbols, date }
	};
}

function setupItem(input: FocusInput): FocusItem | null {
	const setup = input.setup;
	if (!setup || setup.cardVisible) return null;
	// The guided card's order first, so this item names the step the card would; unknown ids are
	// skipped and any step the order leaves out follows in the default order.
	const order = [...(setup.order ?? []).filter((s) => SETUP_ORDER.includes(s)), ...SETUP_ORDER];
	const step = order.find((s) => !setup.done.includes(s));
	return step ? { kind: 'setup', key: `setup:${step}`, params: { step } } : null;
}

/** today: 'yyyy-MM-dd' (the user's local date). */
export function focusItems(
	input: FocusInput,
	today: string,
	dismissed: ReadonlySet<string>
): FocusItem[] {
	return [
		budgetItem(input, today),
		goalsItem(input),
		rebalanceItem(input),
		earningsItem(input, today),
		setupItem(input)
	]
		.filter((i): i is FocusItem => i !== null && !dismissed.has(i.key))
		.slice(0, MAX_ITEMS);
}
