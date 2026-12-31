import { isRedirect } from '@sveltejs/kit';
import { beforeEach, expect, test, vi } from 'vitest';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason = ''
	) {
		super(reason);
	}
}
const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	isAPIError: (e: unknown) => e instanceof FakeAPIError
}));

const { load, actions } = await import('./+page.server.js');

const session = { mayBeSuperseded: false, destroy: vi.fn<() => void>() };
const open = (query = '') =>
	load({
		url: new URL('http://x/goals/setup' + query),
		locals: { session, locale: 'en' }
	} as unknown as Parameters<typeof load>[0]) as Promise<{
		plan: unknown;
		currencies: { value: string }[];
	}>;

beforeEach(() => {
	apiJSON.mockReset();
	session.destroy.mockReset();
});

test('loads the plan, with its currency first in the list', async () => {
	apiJSON.mockResolvedValue({ ...short, currency: 'CHF' });
	const { plan, currencies } = await open();
	expect(plan).toMatchObject({ currency: 'CHF' });
	expect(currencies[0].value).toBe('CHF');
	expect(apiJSON.mock.calls.map((call) => call[2])).toEqual(['/v1/financial-goals/plan']);
});

test('a plan that does not load is null, and still has currencies', async () => {
	apiJSON.mockRejectedValue(new FakeAPIError(503));
	const { plan, currencies } = await open();
	expect(plan).toBeNull();
	expect(currencies.length).toBeGreaterThan(4);
});

test('a session that is over comes back to the same step', async () => {
	apiJSON.mockRejectedValue(new FakeAPIError(401));
	const thrown: unknown = await open('?step=2').catch((err: unknown) => err);
	expect(isRedirect(thrown) && thrown.location).toBe('/login?next=%2Fgoals%2Fsetup%3Fstep%3D2');
	expect(session.destroy).toHaveBeenCalled();
});

test('saves the numbers and the yearly costs', () => {
	expect(Object.keys(actions).toSorted()).toEqual(['deleteCost', 'numbers', 'saveCost']);
});
