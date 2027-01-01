import { describe, expect, test } from 'vitest';
import { FRICTIONS, GOALS, STEPS, firstStepPath, isGoal, stepOf } from './flow.js';

const at = (query: string) => stepOf(new URL('http://x/onboarding/questionnaire' + query));

describe('the screens', () => {
	test('go from the welcome to the goal to what gets in the way', () => {
		expect(STEPS).toEqual(['welcome', 'goal', 'about']);
	});

	test.each(STEPS)('%s is in the address', (step) => {
		expect(at('?step=' + step)).toBe(step);
	});

	test.each(['', '?step=', '?step=paywall', '?step=Goal', '?step=constructor'])(
		'%j gives the welcome',
		(query) => {
			expect(at(query)).toBe('welcome');
		}
	);
});

describe('the path after the questions', () => {
	test.each([
		['save_for_something', '/goals/setup'],
		['control_spending', '/onboarding/budget'],
		['track_portfolio', '/onboarding/import'],
		['build_wealth', '/onboarding/import'],
		['replace_spreadsheets', '/onboarding/import'],
		// As the iPhone app stores them.
		['seeWhereMoneyGoes', '/onboarding/budget'],
		['saveSpendSmarter', '/onboarding/budget'],
		['saveForSomething', '/goals/setup'],
		['planLongTerm', '/onboarding/import']
	])('%s leads to %s', (goal, path) => {
		expect(firstStepPath(goal)).toBe(path);
	});

	test.each([undefined, '', 'toString'])('%j leads to the holdings', (goal) => {
		expect(firstStepPath(goal)).toBe('/onboarding/import');
	});
});

test('only the offered answers are known', () => {
	expect(GOALS).toHaveLength(5);
	expect(GOALS.every(isGoal)).toBe(true);
	expect(['', 'planLongTerm', undefined].some(isGoal)).toBe(false);
	expect(FRICTIONS).toEqual([
		'scattered_accounts',
		'unclear_progress',
		'manual_tracking',
		'budget_blindspots'
	]);
});
