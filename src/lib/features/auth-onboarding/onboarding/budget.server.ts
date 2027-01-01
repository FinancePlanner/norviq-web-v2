import { fail, isRedirect, redirect, type RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import { formValue } from '#lib/form-value.js';
import { OnboardingKey } from '#lib/server/onboarding.js';
import { isCurrencyCode } from '#lib/features/money/expenses/currencies.server.js';
import { monthStartDate, parseExpensesMonth } from '#lib/features/money/expenses/month.js';
import { getSnapshot } from '#lib/features/money/expenses/planner.server.js';
import type { BudgetSnapshot } from '#lib/features/money/expenses/types.js';
import { PILLARS, readPay, readShare, splitOf, type BudgetStep, type Pillar } from './budget.js';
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

/** The budget of this month, null without one. Throws when it cannot be looked up. */
export async function monthBudget(event: RequestEvent): Promise<BudgetSnapshot | null> {
	const signal = AbortSignal.timeout(CALL_TIMEOUT_MS);
	const budget = await getSnapshot(event, parseExpensesMonth(''), signal);
	if (!budget) return null;
	// A first expense makes the API add a month without a pay. Nobody set that one.
	const own = Object.keys(budget.targetShares ?? {}).some(
		(key) => !PILLARS.some((pillar) => pillar === key)
	);
	return budget.netSalary > 0 || own ? budget : null;
}

/** The POST would replace it, so it is the result. */
export async function showExisting(event: RequestEvent): Promise<void> {
	if (!(await monthBudget(event))) return;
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
		more: Pick<BudgetAnswer, 'wrong' | 'problem'> = {}
	): BudgetAnswer => ({ ...typed, screen, ...more });
	const again = (status: number, ...what: Parameters<typeof answer>) =>
		fail(status, answer(...what));

	if (to === 'pay') return answer('pay');
	const pay = readPay(typed.pay);
	if (pay === null)
		return again(422, 'pay', { wrong: 'pay', problem: 'Enter your monthly take-home pay.' });

	const saves = formValue(form, 'at') === 'split';
	const shares = PILLARS.map((pillar) => readShare(typed.shares[pillar]));
	// The page says what is wrong with it, from what was typed.
	if (saves && splitOf(shares).kind !== 'done') return again(422, 'split', { wrong: 'split' });

	try {
		await showExisting(event);
	} catch (err) {
		if (isRedirect(err)) throw err;
		console.warn('onboarding: look up the budget', err);
		return again(502, saves ? 'split' : 'pay', {
			problem: 'Could not check whether this month already has a budget. Try again.'
		});
	}
	if (!saves) return answer('split');

	try {
		await apiJSON(event, 'POST', '/v1/budget/snapshots', {
			monthStart: monthStartDate(parseExpensesMonth('')),
			netSalary: pay,
			// A fraction of the pay each. Nothing is stored for what was left at 0.
			targetShares: Object.fromEntries(
				PILLARS.flatMap((pillar, i) => (shares[i] ? [[pillar, shares[i] / 100]] : []))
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
