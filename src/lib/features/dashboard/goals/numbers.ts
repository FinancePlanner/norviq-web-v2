// The numbers of the set-up: the form asks for the total of some months, the plan has amounts a
// month.
import { countedMonths } from './plan-state.js';
import type { MoneyPlan, MoneyPlanSettingsInput } from './plan-types.js';

/** What was typed. Undefined is not touched, null is emptied. */
export interface TypedNumbers {
	guess?: number | null;
	income?: number | null;
	spending?: number | null;
	currency?: string;
	/** What the typed totals are for: the plan can count other months later. */
	months?: number;
}

/** How many months the form asks for. */
export const askedMonths = (plan: MoneyPlan): number =>
	plan.realNumber.monthsUsed.length === 0 ? 1 : countedMonths(plan);

const cents = (value: number) => Math.round(value * 100) / 100;

/** What the plan has, as the fields show it. */
export function storedNumbers({ realNumber }: MoneyPlan, months: number) {
	const times = (value: number | null, by: number) => (value === null ? null : cents(value * by));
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

/** Whether there is something to say about where the money goes. */
export const hasRest = (plan: MoneyPlan): boolean =>
	plan.typicalMonth !== null || plan.realNumber.monthsUsed.length < 12;
