import type { components } from '#lib/api/schema.js';
import { formatFloat } from '#lib/format.js';
import type { BudgetPlanItem } from './types.js';

type PlanItemRequest = components['schemas']['BudgetPlanItemRequest'];
type FormEdit = Pick<
	PlanItemRequest,
	'title' | 'plannedAmount' | 'pillar' | 'splitMode' | 'userSharePercent'
>;

/** Only then is the net salary of the item's month needed. */
export const isPercentageOfIncome = (item: BudgetPlanItem) =>
	item.targetType === 'percentageIncome';

/** The form shows the amount to the cent; one that comes back as shown was not edited. */
export const isTypedAmount = (item: BudgetPlanItem, amount: number) =>
	amount !== Number(formatFloat(item.plannedAmount, 2));

/**
 * The whole item with the form's edit in it. The backend replaces an item with
 * what it receives, and clears every field that is missing.
 */
export function updatedPlanItem(
	item: BudgetPlanItem,
	edit: FormEdit,
	netSalary: number | null
): PlanItemRequest {
	const isTyped = isTypedAmount(item, edit.plannedAmount);
	const plannedAmount = isTyped ? edit.plannedAmount : item.plannedAmount;
	// The backend ignores the amount of a percentage item and works it out from the
	// salary. When that gives another amount than this one, the item becomes a fixed
	// one. Same rule as the iPhone app.
	const keepsPercentage =
		isPercentageOfIncome(item) &&
		item.incomePercentage != null &&
		netSalary !== null &&
		Math.abs((netSalary * item.incomePercentage) / 100 - plannedAmount) <=
			(isTyped ? 0.000_001 : 0.01);
	return {
		snapshotId: item.snapshotId,
		...edit,
		plannedAmount,
		categoryId: item.categoryId ?? undefined,
		targetType: keepsPercentage ? 'percentageIncome' : 'fixed',
		incomePercentage: keepsPercentage ? item.incomePercentage : undefined,
		thresholdOverride: item.thresholdOverride ?? undefined,
		allocationKind: item.allocationKind,
		reallocationEligible: item.reallocationEligible,
		destinationFinancialGoalId: item.destinationFinancialGoalId ?? undefined,
		destinationPortfolioListId: item.destinationPortfolioListId ?? undefined
	};
}
