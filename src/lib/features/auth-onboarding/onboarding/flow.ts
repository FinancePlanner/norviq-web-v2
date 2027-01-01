// The questions of a new user: which screens there are, what can be answered, and where the goal
// leads.

export const STEPS = ['welcome', 'goal', 'about'] as const;
export type Step = (typeof STEPS)[number];

/** The screen in ?step=. One that does not exist gives the first. */
export function stepOf(url: URL): Step {
	const asked = url.searchParams.get('step');
	return STEPS.find((step) => step === asked) ?? 'welcome';
}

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

/** The one thing to do after the questions. */
export function firstStepPath(
	goal: string | undefined
): '/goals/setup' | '/onboarding/budget' | '/onboarding/import' {
	if (goal === 'save_for_something') return '/goals/setup';
	if (goal === 'control_spending') return '/onboarding/budget';
	return '/onboarding/import';
}
