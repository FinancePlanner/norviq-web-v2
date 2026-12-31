// What a save sends. Both endpoints replace what is stored, so each builds the
// whole input from a fresh read and puts the change on top.
import type { MoneyPlan, MoneyPlanSettingsInput } from './plan-types.js';
import type { GoalPlan, GoalPlanInput } from './types.js';

/** A key without a value is no change: it must not clear what is stored. */
const given = <T extends object>(change: T): T =>
	Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined)) as T;

export function settingsInput(
	plan: MoneyPlan,
	change: Partial<MoneyPlanSettingsInput>
): MoneyPlanSettingsInput {
	const real = plan.realNumber;
	return {
		currency: plan.currency,
		guess: real.guess,
		extraPerMonth: plan.extraPerMonth,
		fundingOrder: plan.fundingOrder,
		// A budget's income or the recorded spending, sent back, would count as entered.
		...(real.incomeSource === 'entered' && { monthlyIncome: real.monthlyIncome }),
		...(real.spendingSource === 'entered' && { monthlySpending: real.monthlySpending }),
		...given(change)
	};
}

/** `debtBalance` is only ever in the answer when `change` has it. */
export function goalUpdate(goal: GoalPlan, change: Partial<GoalPlanInput>): GoalPlanInput {
	const input: GoalPlanInput = {
		name: goal.name,
		goalType: goal.goalType,
		targetAmount: goal.targetAmount,
		targetDate: goal.targetDate,
		baseCurrency: goal.baseCurrency,
		startingCapital: goal.startingCapital,
		monthlyContribution: goal.monthlyContribution,
		annualContributionGrowth: goal.annualContributionGrowth,
		inflationAssumption: goal.inflationAssumption,
		riskProfile: goal.riskProfile,
		// Left out, the server would put a default in its place.
		expectedAnnualReturn: goal.expectedAnnualReturn,
		status: goal.status,
		kind: goal.kind ?? 'invest',
		...(goal.debtAnnualRate != null && { debtAnnualRate: goal.debtAnnualRate }),
		...(goal.debtMinimumPayment != null && { debtMinimumPayment: goal.debtMinimumPayment }),
		portfolioAllocations: goal.portfolioAllocations ?? [],
		expenseCategoryLinks: goal.expenseCategoryLinks ?? [],
		...given(change)
	};
	// Only an invested goal takes portfolios.
	if (input.kind !== 'invest') input.portfolioAllocations = [];
	return input;
}
