import { fail, isRedirect, redirect, type RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import { formValue } from '#lib/form-value.js';
import { OnboardingKey } from '#lib/server/onboarding.js';
import { isCurrencyCode } from '#lib/features/money/expenses/currencies.server.js';
import { monthStartDate, parseExpensesMonth } from '#lib/features/money/expenses/month.js';
import { getSnapshot } from '#lib/features/money/expenses/planner.server.js';
import type { BudgetSnapshot } from '#lib/features/money/expenses/types.js';
import { BUDGET_PILLARS, normalizeShares, shareOrDefault } from '#lib/features/money/pillars.js';
import { intlLocale } from '#lib/money.js';
import {
	PILLARS,
	readAmount,
	readPay,
	readShare,
	splitOf,
	type BudgetStep,
	type Pillar
} from './budget.js';
import { startCurrency } from './currency.server.js';
import { CALL_TIMEOUT_MS, completeOnboarding } from './onboarding.server.js';

const RESULT = '/onboarding/done?from=budget';

/** What was typed, for the next screen or the same one again. */
export interface BudgetAnswer {
	screen: BudgetStep;
	pay: string;
	/** The one the pay was typed in. */
	currency: string;
	shares: Record<Pillar, string>;
	wrong?: BudgetStep;
	problem?: string;
}

export async function budgetCurrency(event: RequestEvent): Promise<string> {
	const chosen = event.locals.session.getString(OnboardingKey.Currency);
	return chosen || (await startCurrency(event)).currency;
}

/** What a pay is split into, read as the rest of the app reads it. */
export function partsOf({ targetShares }: BudgetSnapshot) {
	const shares = normalizeShares(targetShares);
	const known = new Set(BUDGET_PILLARS.map(({ key }) => key.toLowerCase()));
	return {
		shares: Object.fromEntries(
			BUDGET_PILLARS.map((pillar) => [pillar.key, shareOrDefault(shares, pillar)])
		) as Record<Pillar, number>,
		usual: BUDGET_PILLARS.every((one) => shareOrDefault(shares, one) === one.defaultShare),
		/** It has parts besides these three. */
		others: Object.keys(shares ?? {}).some((key) => !known.has(key.trim().toLowerCase()))
	};
}

/**
 * The budget of this month, and the currency of a month that has none but has expenses. Throws when
 * it cannot be looked up.
 */
export async function monthBudget(
	event: RequestEvent
): Promise<{ budget: BudgetSnapshot | null; spentIn: string }> {
	const signal = AbortSignal.timeout(CALL_TIMEOUT_MS);
	const month = await getSnapshot(event, parseExpensesMonth(''), signal);
	if (!month) return { budget: null, spentIn: '' };
	// For a first expense the API adds a month without a pay and with the usual parts. With any
	// others somebody set it.
	const { usual, others } = partsOf(month);
	if (month.netSalary > 0 || !usual || others) return { budget: month, spentIn: '' };
	return { budget: null, spentIn: month.currencyCode?.trim().toUpperCase() || '' };
}

/**
 * A budget of this month is the result: the POST would replace it. Without one this returns the
 * currency of the expenses in it, which nothing converts.
 */
export async function showExisting(event: RequestEvent): Promise<string> {
	const { budget, spentIn } = await monthBudget(event);
	if (!budget) return spentIn;
	await completeOnboarding(event, 'budget');
	redirect(303, RESULT);
}

/** To ?step=pay it is the way back, to ?step=split the pay or the whole budget. */
export async function answerBudget(event: RequestEvent, to: BudgetStep, form: FormData | null) {
	const currency = formValue(form, 'currency');
	const typed = {
		pay: formValue(form, 'pay'),
		currency: isCurrencyCode(currency) ? currency : await budgetCurrency(event),
		shares: Object.fromEntries(
			PILLARS.map((pillar) => [pillar, formValue(form, `share_${pillar}`)])
		) as Record<Pillar, string>
	};
	const answer = (
		screen: BudgetStep,
		more: Partial<Pick<BudgetAnswer, 'wrong' | 'problem' | 'currency'>> = {}
	): BudgetAnswer => ({ ...typed, screen, ...more });
	const again = (status: number, ...what: Parameters<typeof answer>) =>
		fail(status, answer(...what));

	if (to === 'pay') return answer('pay');
	const pay = readPay(typed.pay, typed.currency);
	if (pay === null) {
		const missing = !typed.pay.trim() || readAmount(typed.pay, typed.currency) === 0;
		const example = new Intl.NumberFormat(intlLocale(event.locals.locale)).format(2600);
		return again(422, 'pay', {
			wrong: 'pay',
			problem: missing ? 'Enter your monthly take-home pay.' : `Enter an amount like ${example}.`
		});
	}

	const saves = formValue(form, 'at') === 'split';
	const shares = PILLARS.map((pillar) => readShare(typed.shares[pillar]));
	// The page says what is wrong with it, from what was typed.
	if (saves && splitOf(shares).kind !== 'done') return again(422, 'split', { wrong: 'split' });

	let spentIn: string;
	try {
		spentIn = await showExisting(event);
	} catch (err) {
		if (isRedirect(err)) throw err;
		console.warn('onboarding: look up the budget', err);
		return again(502, saves ? 'split' : 'pay', {
			problem: 'Could not check whether this month already has a budget. Try again.'
		});
	}
	if (spentIn && spentIn !== typed.currency)
		return again(409, 'pay', {
			currency: spentIn,
			wrong: 'pay',
			problem: `The expenses of this month are in ${spentIn}. Enter your pay in ${spentIn} too.`
		});
	if (!saves) return answer('split');

	try {
		await apiJSON(event, 'POST', '/v1/budget/snapshots', {
			monthStart: monthStartDate(parseExpensesMonth('')),
			netSalary: pay,
			// A fraction of the pay each, also 0: a part that is missing counts as its usual share.
			targetShares: Object.fromEntries(
				PILLARS.map((pillar, i) => [pillar, (shares[i] ?? 0) / 100])
			),
			currencyCode: typed.currency
		});
	} catch (err) {
		const refused = isAPIError(err);
		console.warn('onboarding: save the budget', refused ? err.status : err);
		return again(502, 'split', {
			problem: refused
				? 'Could not save your budget. Check your splits and try again.'
				: 'Could not save your budget. Please try again.'
		});
	}
	await completeOnboarding(event, 'budget');
	redirect(303, RESULT);
}
