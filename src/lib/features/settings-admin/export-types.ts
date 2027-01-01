// What can be exported, in the order of the list on the page.
import type { components } from '#lib/api/schema.js';

type ExportType = components['schemas']['ExportType'];

/** Every type of the server has a label: the compiler asks for a new one. */
const LABELS: Record<ExportType, string> = {
	portfolio: 'Portfolio holdings',
	transactions: 'Transactions',
	watchlist: 'Watchlist',
	insights: 'Insights',
	onboardingAnswers: 'Onboarding answers',
	financialGoals: 'Goals',
	goalContributions: 'Money put towards goals',
	moneyPlan: 'Money plan',
	all: 'Everything'
};

/** For tLabel. */
export const EXPORT_TYPES = new Map<string, string>(Object.entries(LABELS));
