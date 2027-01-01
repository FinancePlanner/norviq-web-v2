import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	isAPIError: () => false
}));

const { actions } = await import('./+page.server.js');

async function request(type: string) {
	const body = new URLSearchParams({ type, format: 'csv' });
	const event = {
		request: new Request('http://localhost/settings/export', { method: 'POST', body })
	};
	try {
		return await actions.default(event as unknown as Parameters<typeof actions.default>[0]);
	} catch (thrown) {
		return thrown;
	}
}

beforeEach(() => void apiJSON.mockReset().mockResolvedValue({}));

describe('POST /settings/export', () => {
	test.each([
		'portfolio',
		'transactions',
		'watchlist',
		'insights',
		'onboardingAnswers',
		'financialGoals',
		'goalContributions',
		'moneyPlan',
		'all'
	])('asks for %s', async (type) => {
		const answer = await request(type);
		expect(apiJSON).toHaveBeenCalledExactlyOnceWith(
			expect.anything(),
			'POST',
			'/v1/api/v3/export',
			{ type, format: 'csv' }
		);
		expect(isRedirect(answer) && answer.location).toBe('/settings/export?requested=1');
	});

	test.each(['', 'everything', 'toString'])('refuses %j', async (type) => {
		expect(await request(type)).toEqual({ errorMessage: 'Choose a valid data type and format.' });
		expect(apiJSON).not.toHaveBeenCalled();
	});
});
