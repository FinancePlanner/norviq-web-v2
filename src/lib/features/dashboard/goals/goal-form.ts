// What the goal form and its action both know. The texts are English sentences, which the page
// translates.
import { isDateRefusal, lastDay } from './plan-state.js';

export const GOAL_TEXT = {
	saved: 'The goal is saved.',
	savedParked: 'The goal is saved as parked.',
	failed: 'Could not save the goal. Try again.',
	unknown: 'Could not check that the goal is saved. Look at your goals before you try again.',
	unsure: 'Could not check that the goal is saved. It is safe to save it again.',
	changed: 'This goal changed in the meantime. Here is what it is now.',
	changedOnly: 'This goal changed in the meantime.',
	removed: 'This goal was removed.',
	statusUnsure: 'Could not check that the goal changed. It is safe to try again.',
	planChanged: 'Your plan changed. Here are the new figures.',
	planChangedOnly: 'Your plan changed.',
	/** With the currency of the plan. */
	ownCurrency: "Your plan is in %@. That can't be changed here.",
	unsupported: 'This currency is not supported',
	numbersUnsure: 'Could not check that your numbers are saved. It is safe to save them again.',
	full: 'Free has no room for another active goal. You can save this one as parked.',
	name: 'Enter a name.',
	price: 'Enter what it will cost.',
	saving: 'Enter an amount, or 0.',
	currency: 'Choose a currency.',
	date: 'Choose a date.',
	savingsRate: 'A savings rate must be between 0% and 10%',
	portfolio: 'Choose a portfolio.',
	share: 'Enter a share of the portfolio, up to 100%.',
	monthly: 'Enter what you put in each month, or 0.',
	balance: 'Enter what you still owe.',
	debtRate: 'Enter the interest for a year, from 0% to 100%.',
	minimum: 'Enter the smallest payment allowed, or 0.',
	unread: 'Could not read this number. Use digits, and a point for decimals.',
	logged: 'The money is logged.',
	logAmount: 'Enter an amount above 0.',
	logDay: 'Contribution must be positive and cannot be in the future',
	logUnknown: 'Could not check that the money is logged. Look at the list before you try again.'
} as const;

/** A goal that did not load again cannot be shown as it is now. */
export const goalProblem = (problem: string, loaded: boolean) =>
	problem === GOAL_TEXT.changed && !loaded ? GOAL_TEXT.changedOnly : problem;

/** Without the new plan there are no new figures. */
export const planProblem = (problem: string, loaded: boolean) =>
	problem === GOAL_TEXT.planChanged && !loaded ? GOAL_TEXT.planChangedOnly : problem;

/** The longest name a goal can be given here. */
export const MAX_NAME = 80;

/** The fields. A changed balance is posted as debtBalance, a new one as targetAmount. */
export type GoalField =
	| 'name'
	| 'targetAmount'
	| 'startingCapital'
	| 'baseCurrency'
	| 'targetDate'
	| 'interest'
	| 'portfolioId'
	| 'allocationPercentage'
	| 'riskProfile'
	| 'monthlyContribution'
	| 'debtMinimumPayment';

const ABOUT: Record<string, GoalField> = {
	[GOAL_TEXT.name]: 'name',
	'Goal name is required': 'name',
	[GOAL_TEXT.price]: 'targetAmount',
	[GOAL_TEXT.balance]: 'targetAmount',
	[GOAL_TEXT.saving]: 'startingCapital',
	[GOAL_TEXT.currency]: 'baseCurrency',
	'Base currency must be a 3-letter code': 'baseCurrency',
	[GOAL_TEXT.unsupported]: 'baseCurrency',
	[GOAL_TEXT.date]: 'targetDate',
	[GOAL_TEXT.savingsRate]: 'interest',
	[GOAL_TEXT.debtRate]: 'interest',
	[GOAL_TEXT.portfolio]: 'portfolioId',
	'Create a portfolio before creating a financial goal': 'portfolioId',
	'Portfolio not found': 'portfolioId',
	'Portfolio allocation percentages must be greater than 0 and at most 100': 'allocationPercentage',
	'Active goal allocations for a portfolio cannot exceed 100%': 'portfolioId',
	[GOAL_TEXT.share]: 'allocationPercentage',
	'Expected return must remain within one percentage point of the selected risk profile':
		'riskProfile',
	[GOAL_TEXT.monthly]: 'monthlyContribution',
	[GOAL_TEXT.minimum]: 'debtMinimumPayment'
};

/** The field a refusal is about, null when it is about the whole goal. */
export function problemField(problem: string): GoalField | null {
	if (isDateRefusal(problem)) return 'targetDate';
	if (problem.startsWith('This goal already has history in ')) return 'baseCurrency';
	return ABOUT[problem] ?? null;
}

const included = (limit: number) => `Free includes ${limit} active goal${limit === 1 ? '' : 's'}.`;

/** Before and after a goal is saved as parked, because the plan has no room for it. */
export const parkedNote = (limit: number): string =>
	`${included(limit)} This one is saved as parked.`;

const PARK_IT = 'You can save this one as parked.';

/** The server had no room for a new active goal. The limit is null when it did not say it. */
export const fullNote = (limit: number | null): string =>
	limit === null ? GOAL_TEXT.full : `${included(limit)} ${PARK_IT}`;

export const offersParking = (problem: string): boolean => problem.endsWith(PARK_IT);

/** The server had no room to make a goal active again. */
export const upgradeNote = (limit: number | null): string =>
	`${limit === null ? 'Free has no room for another active goal.' : included(limit)} Park one, or see Pro.`;

/** 18 → 0.18. Counted in ten-thousandths of a percent, so that 14.5 is exactly 0.145. */
export const fraction = (percent: number): number => Math.round(percent * 10_000) / 1_000_000;

/** 0.145 → 14.5 */
export const percentage = (share: number): number => Math.round(share * 1_000_000) / 10_000;

/** The same day a year later, as 'YYYY-MM-DD'. */
export function yearLater(day: string): string {
	const month = `${Number(day.slice(0, 4)) + 1}${day.slice(4, 7)}`;
	const last = lastDay(month);
	const same = month + day.slice(7);
	return same < last ? same : last;
}
