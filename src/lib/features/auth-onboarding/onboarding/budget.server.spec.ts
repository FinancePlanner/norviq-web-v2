import { beforeEach, describe, expect, it, vi } from 'vitest';
import { translateLabel } from '#lib/i18n/index.js';

const apiJSON = vi.fn<(event: unknown, method: string, path: string, body?: unknown) => unknown>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...args: Parameters<typeof apiJSON>) => apiJSON(...args),
	isAPIError: () => false
}));

const { submitBudget } = await import('./budget.server.js');

const submit = () => {
	const fd = new FormData();
	const typed = {
		month: '2026-12',
		net_salary: '2500',
		share_fundamentals: '50',
		share_futureYou: '30',
		share_fun: '20'
	};
	for (const [k, v] of Object.entries(typed)) fd.set(k, v);
	return submitBudget({} as Parameters<typeof submitBudget>[0], fd);
};
const has = (targetShares?: Record<string, number>) =>
	apiJSON.mockImplementation((_, method) =>
		Promise.resolve(method === 'GET' && targetShares ? [{ targetShares }] : [])
	);
const writes = () => apiJSON.mock.calls.filter(([, method]) => method !== 'GET');

beforeEach(() => {
	apiJSON.mockReset();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('the onboarding budget', () => {
	it.each([
		['there is none', undefined],
		['it has only the three pillars', { fundamentals: 0.4, futureYou: 0.4, fun: 0.2 }]
	])('writes the month’s budget when %s', async (_, shares) => {
		has(shares);
		expect(await submit()).toBe('');
		expect(writes()).toHaveLength(1);
	});

	it('leaves a budget with a custom pillar as it is, and says so', async () => {
		has({ fundamentals: 0.4, futureYou: 0.3, fun: 0.2, travel: 0.1 });
		const message = await submit();
		expect(message).toBe(
			'This month already has a budget with your own pillars. Skip this step to keep it.'
		);
		expect(translateLabel('pt-PT', message)).not.toBe(message);
		expect(writes()).toEqual([]);
	});

	it('writes nothing when it cannot look the budget up', async () => {
		apiJSON.mockRejectedValue(new Error('down'));
		expect(await submit()).toBe('Could not save your budget. Please try again.');
		expect(writes()).toEqual([]);
	});
});
