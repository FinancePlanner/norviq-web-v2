// What a save sends. Both endpoints replace what is stored, so each builds the
// whole input from a fresh read and puts the change on top.
import type { GoalKind, MoneyPlan, MoneyPlanSettingsInput } from './plan-types.js';
import type { GoalPlan, GoalPlanInput, PlanningGoalPortfolioAllocation } from './types.js';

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

/** What no form asks for, for a goal that starts as this kind. */
export const notAsked = (kind: GoalKind) => ({
	monthlyContribution: 0,
	annualContributionGrowth: 0,
	inflationAssumption: kind === 'invest' ? 0.02 : 0
});

const RISK_RETURN: Record<string, number> = {
	conservative: 0.04,
	moderate: 0.06,
	aggressive: 0.08
};
/** The server takes a return at most one point away from that of the risk profile. */
const fits = (annualReturn: number, riskProfile: string) =>
	Math.abs(annualReturn - (RISK_RETURN[riskProfile] ?? annualReturn)) < 0.010_001;

/** The portfolios of a goal. An invested one without any row counts as all of its portfolio. */
export const allocationsOf = (goal: GoalPlan): PlanningGoalPortfolioAllocation[] =>
	goal.portfolioAllocations?.length
		? goal.portfolioAllocations
		: (goal.kind ?? 'invest') === 'invest' && goal.portfolioListId
			? [
					{
						id: crypto.randomUUID(),
						portfolioListId: goal.portfolioListId,
						allocationPercentage: 100
					}
				]
			: [];

/** `debtBalance` is only ever in the answer when `change` has it. */
export function goalUpdate(goal: GoalPlan, change: Partial<GoalPlanInput>): GoalPlanInput {
	const was = goal.kind ?? 'invest';
	const kind = change.kind ?? was;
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
		kind,
		...(goal.debtAnnualRate != null && { debtAnnualRate: goal.debtAnnualRate }),
		...(goal.debtMinimumPayment != null && { debtMinimumPayment: goal.debtMinimumPayment }),
		portfolioAllocations: allocationsOf(goal),
		expenseCategoryLinks: goal.expenseCategoryLinks ?? [],
		...(kind !== was && notAsked(kind)),
		...given(change)
	};
	// Without a return the server takes that of the risk profile.
	if (
		kind === 'invest' &&
		change.expectedAnnualReturn === undefined &&
		(was !== kind ||
			(input.riskProfile !== goal.riskProfile &&
				!fits(goal.expectedAnnualReturn, input.riskProfile)))
	)
		delete input.expectedAnnualReturn;
	// Only an invested goal takes portfolios.
	if (kind !== 'invest') input.portfolioAllocations = [];
	return input;
}
