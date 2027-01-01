// The questions of a new user: which screens there are, what can be answered, and where the goal
// leads.

export const STEPS = ['welcome', 'goal', 'about'] as const;
export type Step = (typeof STEPS)[number];

/** The screen in ?step=. One that does not exist gives the first. */
export function stepOf(url: URL): Step {
	const asked = url.searchParams.get('step');
	return STEPS.find((step) => step === asked) ?? 'welcome';
}

/** The screens that analytics counts, by these names and with nothing else. */
export type SeenScreen =
	Step | 'plans' | 'holdings' | 'holdings_csv' | 'holdings_manual' | 'pay' | 'split' | 'result';

/** As the API stores them. */
export const GOALS = [
	'save_for_something',
	'control_spending',
	'track_portfolio',
	'build_wealth',
	'replace_spreadsheets'
] as const;
export type Goal = (typeof GOALS)[number];
export const isGoal = (value: unknown): value is Goal => GOALS.some((goal) => goal === value);

export const FRICTIONS = [
	'scattered_accounts',
	'unclear_progress',
	'manual_tracking',
	'budget_blindspots'
] as const;
export type Friction = (typeof FRICTIONS)[number];

/** The one thing to do after the questions. The iPhone app stores goals under other names. */
export function firstStepPath(
	goal: string | undefined
): '/goals/setup' | '/onboarding/budget' | '/onboarding/import' {
	switch (goal) {
		case 'save_for_something':
		case 'saveForSomething':
			return '/goals/setup';
		case 'control_spending':
		case 'seeWhereMoneyGoes':
		case 'saveSpendSmarter':
			return '/onboarding/budget';
		default:
			return '/onboarding/import';
	}
}

/** The ways to add holdings. */
export const HOLDINGS_WAYS = ['csv', 'manual', 'later'] as const;
export type HoldingsWay = (typeof HOLDINGS_WAYS)[number];

/** What the last page offers, and where that is. */
export const NEXT_PATHS = {
	goal: '/goals/setup',
	budget: '/expenses',
	holding: '/portfolio'
} as const;
export type NextThing = keyof typeof NEXT_PATHS;
