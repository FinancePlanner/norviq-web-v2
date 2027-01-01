// The money plan as the API sends it (MoneyPlan*, YearlyCost* in openapi.yaml).
// A number that is not known is null, never 0. Months are 'YYYY-MM', in UTC.

export type GoalKind = 'invest' | 'savings' | 'debt';
export type GoalStatus = 'active' | 'paused' | 'completed' | 'archived';
export type FundingOrder = 'nearest_first' | 'side_by_side';

export interface MoneyPlan {
	currency: string;
	approximate: boolean;
	missingCurrencies: string[];
	calculatedAt: string;
	isSetUp: boolean;
	needs: ('income' | 'spending' | 'goals')[];
	openMonth: string;
	openUntil: string;
	firstPaymentMonth: string;
	fundingOrder: FundingOrder;
	realNumber: MoneyPlanRealNumber;
	extraPerMonth: number;
	available: number | null;
	need: number | null;
	difference: number | null;
	coveragePercent: number | null;
	extraToCover: number | null;
	goals: MoneyPlanGoal[];
	parked: MoneyPlanParkedGoal[];
	leftOut: MoneyPlanLeftOutGoal[];
	typicalMonth: MoneyPlanTypicalMonth | null;
	yearlyCosts: YearlyCost[];
}

export interface MoneyPlanRealNumber {
	amount: number | null;
	monthlyIncome: number | null;
	incomeSource: 'budget' | 'entered' | null;
	incomeConfirmedAt: string | null;
	askIncomeAgain: boolean;
	monthlySpending: number | null;
	spendingSource: 'recorded' | 'entered' | null;
	futureYou: number | null;
	yearlyCostsNotInSpending: number | null;
	guess: number | null;
	guessDifference: number | null;
	monthsUsed: string[];
	monthsWithoutSpending: string[];
	monthsWithoutRate: string[];
	monthsWithAmountTooLarge: string[];
	monthsWithGuessedCurrency: string[];
}

export interface MoneyPlanGoal {
	id: string;
	name: string;
	kind: GoalKind;
	currency: string;
	targetAmount: number;
	targetAmountInPlanCurrency: number;
	savedAtMonthStart: number;
	loggedThisMonth: number;
	targetMonth: string;
	monthsLeft: number;
	datePassed: boolean;
	complete: boolean;
	monthlyNeed: number;
	thisMonth: number | null;
	finishMonth: string | null;
	late: boolean | null;
	unpricedSymbols: string[];
	isEstimate: boolean;
	/** Absent for a debt. */
	suggestedPlace?: 'savings' | 'invested';
	highestPrice: number | null;
	earliestMonth: string | null;
	/** Absent for the other kinds. */
	debt?: MoneyPlanDebt;
}

export interface MoneyPlanDebt {
	balance: number;
	minimumPayment: number;
	payment: number;
	newMoney: number;
	interest: number;
	monthsOnMinimum: number | null;
	interestOnMinimum: number | null;
	neverClearsOnMinimum: boolean;
}

export interface MoneyPlanParkedGoal {
	id: string;
	name: string;
	kind: GoalKind;
	currency: string;
	targetAmount: number;
	targetMonth: string;
}

export interface MoneyPlanLeftOutGoal {
	id: string;
	name: string;
	reason: 'no_exchange_rate' | 'no_price' | 'amount_too_large';
}

export interface MoneyPlanTypicalMonth {
	takeHome: number;
	fundamentals: number;
	fun: number;
	other: number;
	left: number;
	gap: number;
	yearlyCosts: number;
	notFound: number;
	matchesYear: boolean;
}

export interface MoneyPlanClosedMonth {
	month: string;
	logged: { goalId: string; amount: number; currency: string }[];
	unallocated: number;
	plan: MoneyPlan;
}

/** A debt after closing a month, to ask whether its balance is right. */
export interface DebtToCheck {
	id: string;
	name: string;
	balance: number;
	currency: string;
}

export interface MoneyPlanSettingsInput {
	currency?: string;
	monthlyIncome?: number | null;
	confirmIncome?: boolean | null;
	monthlySpending?: number | null;
	guess?: number | null;
	extraPerMonth?: number | null;
	fundingOrder?: FundingOrder | null;
	firstPaymentMonth?: string | null;
}

export interface MoneyPlanCloseMonthInput {
	transfersDone: boolean;
	spendingNormal: boolean;
	yearlyCostsKnown: boolean;
	amount: number;
	currency: string;
}

export interface MoneyPlanPreviewInput {
	settings?: MoneyPlanSettingsInput | null;
	goals?: MoneyPlanGoalChange[];
}

export interface MoneyPlanGoalChange {
	id: string;
	targetAmount?: number | null;
	targetDate?: string | null;
	status?: GoalStatus | null;
}

export interface YearlyCostInput {
	name: string;
	amount: number;
	currency: string;
	month: number;
}

export interface YearlyCost extends YearlyCostInput {
	id: string;
}
