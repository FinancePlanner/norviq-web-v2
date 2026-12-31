// Small texts that more than one part of the goals page writes.
import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
import { intlLocale, money, wholeMoney } from '#lib/money.js';
import { GOAL_TEXT } from './goal-form.js';
import {
	gap,
	monthLabel,
	monthsBetween,
	openGoals,
	sharing,
	shownFigures,
	type PlanState
} from './plan-state.js';
import type { GoalKind, MoneyPlan, MoneyPlanGoal, MoneyPlanParkedGoal } from './plan-types.js';

/** A whole amount, with ≈ when it was converted. */
export function amount(value: number, currency: string, converted = false): string {
	const text = wholeMoney(value, currency, locale());
	return converted ? `≈\u00a0${text}` : text;
}

/** An amount someone logged or still owes: "€514", and cents only when it has them. */
export function exactAmount(value: number, currency: string, converted = false): string {
	const cents = Math.round(value * 100);
	const text = (cents % 100 === 0 ? wholeMoney : money)(cents / 100, currency, locale());
	return converted ? `≈\u00a0${text}` : text;
}

/** "€5,000 by Dec 2027", in the goal's own currency. A debt says what is still owed. */
export function goalPrice(goal: MoneyPlanGoal | MoneyPlanParkedGoal, planCurrency: string): string {
	const month = monthLabel(goal.targetMonth, locale());
	if ('debt' in goal && goal.debt) {
		const owed = amount(goal.debt.balance, planCurrency, goal.currency !== planCurrency);
		return t('%@ to clear by %@', owed, month);
	}
	return t('%@ by %@', amount(goal.targetAmount, goal.currency), month);
}

/** What a goal needs each month. The only goal needs what the answer of the plan says. */
const ownNeed = (goal: MoneyPlanGoal, plan: MoneyPlan) =>
	Math.round(goal.monthlyNeed === plan.need ? (shownFigures(plan).need ?? 0) : goal.monthlyNeed);

const cashIn = (plan: MoneyPlan, goal: MoneyPlanGoal) => (value: number) =>
	amount(value, plan.currency, goal.currency !== plan.currency);

/** "€417", what a goal needs each month. */
export const monthlyNeed = (goal: MoneyPlanGoal, plan: MoneyPlan): string =>
	cashIn(plan, goal)(ownNeed(goal, plan));

/** Why the plan does not count an active goal, or ''. */
export function whyLeftOut(plan: MoneyPlan, id: string): string {
	switch (plan.leftOut.find((one) => one.id.toLowerCase() === id.toLowerCase())?.reason) {
		case 'no_exchange_rate':
			return t('Not counted, because there is no exchange rate.');
		case 'no_price':
			return t('Not counted, because no holding has a price.');
		case 'amount_too_large':
			return t('Not counted, because an amount is too large.');
		default:
			return '';
	}
}

/** What the form of an emergency fund starts with. */
export const emergencyStart = (price: number | null) => ({
	name: t('Emergency fund'),
	goalType: 'emergency_fund',
	price,
	priceHint: price === null ? '' : t('Three months of what you spend.')
});

/** "€417 a month on its own". A debt says it next to what is paid already. */
export function goalNeed(goal: MoneyPlanGoal, plan: MoneyPlan): string {
	const cash = cashIn(plan, goal);
	const own = ownNeed(goal, plan);
	return goal.debt
		? t('%@ a month on top of the %@ you pay', cash(own), cash(goal.debt.minimumPayment))
		: t('%@ a month on its own', cash(own));
}

function duration(months: number): string {
	if (months >= 24) return t('about %@ years', Math.round(months / 12));
	return months === 1 ? t('about 1 month') : t('about %@ months', months);
}

export interface DebtText {
	/** What to pay each month, the smallest payment included. */
	payment: string;
	/** Where that comes from, and what it costs. */
	about: string;
	/** What only the smallest payment would do, or ''. */
	minimum: string;
}

/** What clearing a debt by its date costs, next to paying only the smallest payment. */
export function debtText(goal: MoneyPlanGoal, plan: MoneyPlan): DebtText | null {
	const { debt } = goal;
	if (!debt || goal.complete || goal.datePassed) return null;
	const cash = cashIn(plan, goal);
	const own = ownNeed(goal, plan);
	const least = Math.round(debt.minimumPayment);
	const interest = Math.round(debt.interest);
	const about = [
		least > 0 &&
			(own > 0
				? t('That is %@ on top of the %@ you already pay.', cash(own), cash(least))
				: t('The smallest payment is enough.')),
		interest > 0 && t('Interest: %@.', cash(interest))
	];
	let minimum = '';
	if (least > 0 && own > 0) {
		// An estimate over years, so to the nearest ten.
		const exact = debt.interestOnMinimum ?? 0;
		const costs = exact < 100 ? Math.round(exact) : Math.round(exact / 10) * 10;
		if (debt.neverClearsOnMinimum)
			minimum = t('With only the smallest payment this debt never clears.');
		else if (debt.monthsOnMinimum !== null)
			minimum =
				costs > 0
					? t(
							'With only the smallest payment it takes %@ and costs about %@ in interest.',
							duration(debt.monthsOnMinimum),
							cash(costs)
						)
					: t('With only the smallest payment it takes %@.', duration(debt.monthsOnMinimum));
	}
	return { payment: cash(own + least), about: about.filter(Boolean).join(' '), minimum };
}

/** "2 months late". Early is below 0. */
export function lateness(months: number): string {
	if (months === 0) return t('On time');
	if (months > 0) return months === 1 ? t('1 month late') : t('%@ months late', months);
	return months === -1 ? t('1 month early') : t('%@ months early', -months);
}

export interface Verdict {
	/** The month it is reached, or ''. */
	finish: string;
	/** Next to the date the reader set. Empty while the money is unknown. */
	text: string;
	warn: boolean;
}

/** When a goal is reached. */
export function verdict(goal: MoneyPlanGoal): Verdict {
	if (goal.complete) return { finish: '', text: t('Done'), warn: false };
	const finish = goal.finishMonth ? monthLabel(goal.finishMonth, locale()) : '';
	const warn = goal.late === true || goal.datePassed;
	const said = () => {
		if (goal.datePassed) return t('The date has passed');
		if (!goal.finishMonth) return goal.late ? t('Not at this pace') : '';
		return lateness(monthsBetween(goal.targetMonth, goal.finishMonth));
	};
	return { finish, text: said(), warn };
}

/** The answer in a few words: "€180 a month short". */
export function answerHeading(plan: MoneyPlan, view: PlanState): string {
	const cash = (value: number) => amount(value, plan.currency, plan.approximate);
	const available = shownFigures(plan).available ?? 0;
	switch (view) {
		case 'setup':
			return plan.goals.length + plan.parked.length + plan.leftOut.length > 0
				? t('Check your numbers first')
				: t('What are you saving for?');
		case 'numbers':
			return t('Tell us two numbers');
		case 'belowZero':
			return available === 0
				? t('Nothing left for goals each month')
				: t('%@ a month short of zero', cash(gap(plan)));
		case 'noGoals':
			return t('You have %@ a month for goals', cash(available));
		case 'short':
			return t('%@ a month short', cash(gap(plan)));
		case 'exact':
			return t('Just enough each month');
		case 'spare':
			return t('%@ a month to spare', cash(gap(plan)));
	}
}

/** The amount that is there for the goals, taken apart, or '' when nothing was added to it. */
export function whereFrom(plan: MoneyPlan): string {
	const cash = (value: number) => amount(value, plan.currency, plan.approximate);
	const { real, extra } = shownFigures(plan);
	if (real === null || extra <= 0) return '';
	return real < 0
		? t(
				'That is the %@ extra you add, less the %@ that goes out above what comes in.',
				cash(extra),
				cash(-real)
			)
		: t('%@ of it is extra you add.', cash(extra));
}

function getFirst(kinds: GoalKind[]): string {
	switch (kinds.join(' ')) {
		case 'debt':
			return t('Debts get their amount first.');
		case 'invest':
			return t('Invested goals get their amount first.');
		case 'savings':
			return t('Savings with interest get their amount first.');
		case 'debt invest':
			return t('Debts and invested goals get their amount first.');
		case 'debt savings':
			return t('Debts and savings with interest get their amount first.');
		case 'invest savings':
			return t('Invested goals and savings with interest get their amount first.');
		default:
			return t('Debts, invested goals and savings with interest get their amount first.');
	}
}

/** Which goal gets its money first. '' with one goal, and when it is not known. */
export function sharingText(plan: MoneyPlan, earning: string[] | null): string {
	const shares = sharing(plan, earning);
	if (!shares || openGoals(plan).length < 2) return '';
	const { first, others } = shares;
	const together = plan.fundingOrder === 'side_by_side';
	if (first.length === 0)
		return together
			? t('Every goal gets a share each month. The nearest one takes longer.')
			: t('All your money goes to the goal with the nearest date first.');
	const rest = () => {
		if (others.length === 0)
			return t('When there is not enough, the one with the nearest date comes first.');
		if (others.length === 1) return t('The rest goes to the other goal.');
		return together
			? t('The other goals share the rest, and the one with the nearest date takes longer.')
			: t('The rest goes to the other goals, the one with the nearest date first.');
	};
	return `${getFirst(first)} ${rest()}`;
}

/** "August to November" for months in a row, else each by name. The year only when it differs. */
export function monthNames(months: string[]): string {
	const years = new Set(months.map((month) => month.slice(0, 4)));
	const format = new Intl.DateTimeFormat(intlLocale(locale()), {
		month: 'long',
		year: years.size > 1 ? 'numeric' : undefined,
		timeZone: 'UTC'
	});
	const names = months.map((month) => format.format(new Date(`${month}-01T00:00:00Z`)));
	const inARow = months.every((month, i) => i === 0 || monthsBetween(months[i - 1], month) === 1);
	return months.length > 2 && inARow
		? t('%@ to %@', names[0], names[names.length - 1])
		: names.join(', ');
}

/** "March", from its number. */
export function yearMonth(month: number): string {
	return monthNames([`2000-${String(month).padStart(2, '0')}`]);
}

/** "7 February", from 'YYYY-MM-DD'. */
export function dayAndMonth(day: string): string {
	const language = locale() === 'pt-PT' ? 'pt-PT' : 'en-GB';
	return new Intl.DateTimeFormat(language, {
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	}).format(new Date(`${day}T00:00:00Z`));
}

// What a refusal asks for when the page already did it.
const LOAD_AGAIN = / Load (?:the plan again|it again|it again before closing the month)\.$/;

/**
 * What an action said, in the reader's language. Months have their names, and it only speaks of
 * new figures, or of loading them, as far as that is so.
 */
export function problemText(problem: string, loaded: boolean): string {
	const changedOnly = problem === GOAL_TEXT.planChanged && !loaded;
	const said = loaded ? problem.replace(LOAD_AGAIN, '') : problem;
	return tLabel(changedOnly ? GOAL_TEXT.planChangedOnly : said).replace(
		/\b\d{4}-(?:0[1-9]|1[0-2])\b/g,
		(month) => monthNames([month])
	);
}
