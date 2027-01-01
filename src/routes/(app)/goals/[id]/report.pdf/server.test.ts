import { beforeEach, expect, test, vi } from 'vitest';

const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({ apiJSON: (...a: unknown[]) => apiJSON(...a) }));

const { GET } = await import('./+server.js');

const id = '11111111-1111-4111-8111-111111111111';
const goal = {
	id,
	name: 'Retire early',
	kind: 'invest',
	targetAmount: 5000,
	targetDate: '2040-12-01',
	baseCurrency: 'EUR'
};
const progress = {
	goalId: id,
	currency: 'EUR',
	currentValue: 90,
	targetAmount: 5000,
	percentComplete: 1.8,
	plannedValueToday: 100,
	projectedValueAtTarget: 4000,
	projectedCompletionDate: null,
	driftAmount: -10,
	driftMonths: 2,
	driftState: 'behind',
	plannedMonthlyContribution: 150,
	observedMonthlyContribution: 120,
	trajectory: [{ date: '2026-12-31', plannedValue: 100, actualValue: 90, projectedValue: 90 }],
	warnings: [],
	calculatedAt: '2026-12-31T00:00:00Z'
};

const get = async () => GET({ params: { id } } as Parameters<typeof GET>[0]);
/** The API with this goal, null when it does not answer. */
const api = (stored: object | null) =>
	apiJSON.mockImplementation((_event, _method, path) => {
		if (String(path).endsWith('/progress')) return Promise.resolve(progress);
		return stored ? Promise.resolve(stored) : Promise.reject(new Error('404'));
	});
beforeEach(() => apiJSON.mockReset());

test.each(['invest', undefined])('an invested goal has a report (%s)', async (kind) => {
	api({ ...goal, kind });
	const response = await get();
	expect(response.status).toBe(200);
	expect(response.headers.get('Content-Type')).toBe('application/pdf');
	expect((await response.text()).slice(0, 5)).toBe('%PDF-');
});

test.each(['savings', 'debt'])('%s has none, as if there was no such goal', async (kind) => {
	api(null);
	const missing = await get();
	apiJSON.mockClear();
	api({ ...goal, kind });
	const refused = await get();
	expect([refused.status, await refused.text()]).toEqual([missing.status, await missing.text()]);
	expect(refused.headers.get('Content-Type')).toBe(missing.headers.get('Content-Type'));
	expect(apiJSON).toHaveBeenCalledTimes(1);
});
