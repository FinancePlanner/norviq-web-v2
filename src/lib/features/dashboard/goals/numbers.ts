// The numbers of the set-up: the form asks for the total of some months, the plan has amounts a
// month.
import { countedMonths } from './plan-state.js';
import type { MoneyPlan, MoneyPlanSettingsInput } from './plan-types.js';

export type NumberKey = 'guess' | 'income' | 'spending';

/** What was typed. Undefined is not touched, null is emptied. */
export interface TypedNumbers {
	guess?: number | null;
	income?: number | null;
	spending?: number | null;
	/** The chosen one. */
	currency?: string;
	/** The one each amount was typed under. */
	amountsIn?: Partial<Record<NumberKey, string>>;
	/** What the typed totals are for: the plan can count other months later. */
	months?: number;
}

/** How many months the form asks for. */
export const askedMonths = (plan: MoneyPlan): number =>
	plan.realNumber.monthsUsed.length === 0 ? 1 : countedMonths(plan);

const cents = (value: number) => Math.round(value * 100) / 100;

/** A monthly amount in cents, times the months, can miss the whole total it was made of. */
function wholeTotal(monthly: number, months: number): number {
	const exact = monthly * months;
	const whole = Math.round(exact);
	return Math.abs(exact - whole) <= months * 0.005 + 1e-6 ? whole : cents(exact);
}

/** What the plan has, as the fields show it. */
export function storedNumbers({ realNumber }: MoneyPlan, months: number) {
	const times = (value: number | null, by: number) =>
		value === null ? null : wholeTotal(value, by);
	return {
		guess: times(realNumber.guess, 1),
		income: times(realNumber.monthlyIncome, months),
		spending: times(realNumber.monthlySpending, months)
	};
}

/** What was typed, as amounts a month. */
export function typedSettings(typed: TypedNumbers, months: number): MoneyPlanSettingsInput {
	const aMonth = (total: number | null, by: number) => (total === null ? null : cents(total / by));
	const { guess, income, spending } = typed;
	return {
		...(guess !== undefined && { guess: aMonth(guess, 1) }),
		...(income !== undefined && { monthlyIncome: aMonth(income, months) }),
		...(spending !== undefined && { monthlySpending: aMonth(spending, months) })
	};
}

/** Whether the spending is that of the log, over this many months. */
const logged = ({ realNumber }: MoneyPlan) =>
	realNumber.spendingSource === 'recorded' ? realNumber.monthsUsed.length : 0;

/** Whether the real number is about a whole year of spending. */
export const knowsTheYear = (plan: MoneyPlan): boolean => logged(plan) === 12;

/**
 * Whether there is something to say about where the money goes. Without a typical month a yearly
 * cost only counts when the log misses months.
 */
export const hasRest = (plan: MoneyPlan): boolean =>
	plan.typicalMonth !== null || (logged(plan) > 0 && !knowsTheYear(plan));
