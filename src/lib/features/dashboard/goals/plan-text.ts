// Small texts that more than one part of the goals page writes.
import { locale, t } from '#lib/i18n/context.svelte.js';
import { intlLocale, money, wholeMoney } from '#lib/money.js';
import { gap, monthLabel, monthsBetween, shownFigures, type PlanState } from './plan-state.js';
import type { MoneyPlan, MoneyPlanGoal, MoneyPlanParkedGoal } from './plan-types.js';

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
