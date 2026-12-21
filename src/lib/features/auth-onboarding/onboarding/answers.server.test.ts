import { beforeEach, expect, test, vi } from 'vitest';

const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	apiFetch: vi.fn<() => unknown>(),
	api: vi.fn<() => unknown>(),
	isAPIError: () => false
}));

const { hasOnboardingAnswers, onboardingAnswersBody, saveOnboardingAnswers } =
	await import('./onboarding.server.js');

const event = {} as never;

beforeEach(() => {
	apiJSON.mockReset();
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

test('the body carries the form values as sent, trimmed and de-duplicated', () => {
	expect(
		onboardingAnswersBody(
			' control_spending ',
			['scattered_accounts', 'budget_blindspots', 'scattered_accounts'],
			['import_csv'],
			['monthly_budget', '']
		)
	).toEqual({
		goal: 'control_spending',
		painPoints: ['scattered_accounts', 'budget_blindspots'],
		holdingsPreference: ['import_csv'],
		spendingPreference: ['monthly_budget']
	});
});

test('no goal means no goal key, and nothing at all is not an answer set', () => {
	const none = onboardingAnswersBody('', [], [], []);
	expect(none).toEqual({ painPoints: [], holdingsPreference: [], spendingPreference: [] });
	expect(hasOnboardingAnswers(none)).toBe(false);
	expect(hasOnboardingAnswers(onboardingAnswersBody('', ['manual_tracking'], [], []))).toBe(true);
	expect(hasOnboardingAnswers(onboardingAnswersBody('build_wealth', [], [], []))).toBe(true);
});

test('answers are PUT to the account once, without replace', async () => {
	apiJSON.mockResolvedValue({ goal: 'build_wealth' });
	const answers = onboardingAnswersBody('build_wealth', ['unclear_progress'], [], []);

	expect(await saveOnboardingAnswers(event, answers)).toBe(true);

	expect(apiJSON).toHaveBeenCalledTimes(1);
	const [, method, path, body] = apiJSON.mock.calls[0];
	expect(method).toBe('PUT');
	expect(path).toBe('/v1/onboarding/answers');
	expect(body).toEqual(answers);
	// First write wins on the server; the questionnaire never asks to overwrite.
	expect(body).not.toHaveProperty('replace');
});

test('an empty questionnaire is not sent', async () => {
	expect(await saveOnboardingAnswers(event, onboardingAnswersBody('', [], [], []))).toBe(false);
	expect(apiJSON).not.toHaveBeenCalled();
});

test('a failed write does not fail the questionnaire', async () => {
	apiJSON.mockRejectedValue(new Error('backend down'));
	const answers = onboardingAnswersBody('track_portfolio', [], [], []);
	await expect(saveOnboardingAnswers(event, answers)).resolves.toBe(false);
});
