import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { parkedNote } from '#lib/features/dashboard/goals/goal-form.js';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason = '',
		public code?: string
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

const overview = { items: [], activeGoalCount: 2, activeGoalLimit: 2, isPro: false };
const session = {
	mayBeSuperseded: false,
	destroy: vi.fn<() => void>(),
	signOutForRequest: vi.fn<() => void>()
};

function backend(plan: () => Promise<unknown>, limits: () => Promise<unknown>) {
	apiJSON.mockImplementation((_event, _method, path) =>
		path === '/v1/financial-goals/plan' ? plan() : limits()
	);
}
const loadPage = (query = '') =>
	load({
		url: new URL('http://x/goals' + query),
		locals: { session }
	} as unknown as Parameters<typeof load>[0]);

/** Where the load redirects to. */
async function redirected(query = ''): Promise<{ status: number; location: string }> {
	try {
		await loadPage(query);
	} catch (thrown) {
		if (isRedirect(thrown)) return { status: thrown.status, location: thrown.location };
		throw thrown;
	}
	throw new Error('the load did not redirect');
}

beforeEach(() => {
	apiJSON.mockReset();
	session.mayBeSuperseded = false;
	session.destroy.mockReset();
	session.signOutForRequest.mockReset();
	backend(
		() => Promise.resolve(short),
		() => Promise.resolve(overview)
	);
});

describe('goals load', () => {
	test('asks for the plan and the limit, and for nothing else', async () => {
		expect(await loadPage()).toEqual({
			plan: short,
			activeGoalLimit: 2,
			isPro: false,
			earning: [],
			notice: '',
			problem: ''
		});
		expect(apiJSON.mock.calls.map((call) => call[2])).toEqual([
			'/v1/financial-goals/plan',
			'/v1/financial-goals/overview'
		]);
	});

	test('a plan that fails is null, never an empty one', async () => {
		backend(
			() => Promise.reject(new FakeAPIError(503)),
			() => Promise.resolve(overview)
		);
		expect(await loadPage()).toMatchObject({ plan: null, activeGoalLimit: 2 });
	});

	test('without the overview the page works and the limit is unknown', async () => {
		backend(
			() => Promise.resolve(short),
			() => Promise.reject(new FakeAPIError(503))
		);
		expect(await loadPage()).toMatchObject({ plan: short, activeGoalLimit: null, isPro: null });
	});

	test('tells which savings pay interest', async () => {
		const goal = (id: string, expectedAnnualReturn: number) => ({
			id,
			goal: { id, kind: 'savings', expectedAnnualReturn }
		});
		const items = [goal('AB', 0.02), goal('CD', 0)];
		backend(
			() => Promise.resolve(short),
			() => Promise.resolve({ ...overview, items })
		);
		expect(await loadPage()).toMatchObject({ earning: ['ab'] });
		backend(
			() => Promise.resolve(short),
			() => Promise.reject(new FakeAPIError(503))
		);
		expect(await loadPage()).toMatchObject({ earning: null });
	});

	test.each([
		'The goal is saved.',
		'The goal is saved as parked.',
		'Your numbers are saved.',
		parkedNote(1),
		parkedNote(5)
	])('passes on what another page did: %s', async (notice) => {
		const query = new URLSearchParams({ notice }).toString();
		expect(await loadPage(`?${query}`)).toMatchObject({ notice });
	});

	test.each([
		'?notice=Your+account+is+locked.+Call+us.',
		'?notice=The+goal+is+saved.+Call+us.',
		`?${new URLSearchParams({ notice: `${parkedNote(1)} Call 555.` }).toString()}`,
		'?error=Your+account+is+locked.'
	])('says nothing that somebody else wrote: %s', async (query) => {
		const data = await loadPage(query);
		expect(data).toMatchObject({ notice: '' });
		expect(data).not.toHaveProperty('error');
	});

	test('says that there was no file, and no other problem from the address', async () => {
		const problem = 'Could not get the file. Try again in a minute.';
		expect(await loadPage('?problem=download')).toMatchObject({ problem });
		expect(await loadPage('?problem=Call+us.')).toMatchObject({ problem: '' });
	});

	test('sends an old link to the page of its goal', async () => {
		expect(await redirected('?goal=9D6BFD76-5BC7-4FB6-908A-B57BE3FF4766')).toEqual({
			status: 303,
			location: '/goals/9d6bfd76-5bc7-4fb6-908a-b57be3ff4766'
		});
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test('ignores a goal that is not an id', async () => {
		expect(await loadPage('?goal=//evil.example')).toMatchObject({ plan: short });
	});

	test('a session the backend no longer accepts signs in again', async () => {
		backend(
			() => Promise.reject(new FakeAPIError(401)),
			() => Promise.reject(new FakeAPIError(401))
		);
		expect(await redirected()).toEqual({ status: 303, location: '/login?next=%2Fgoals' });
		expect(session.destroy).toHaveBeenCalledOnce();
	});

	test('keeps the cookie when another request may have renewed the session', async () => {
		session.mayBeSuperseded = true;
		backend(
			() => Promise.reject(new FakeAPIError(401)),
			() => Promise.resolve(overview)
		);
		expect((await redirected()).location).toBe('/login?next=%2Fgoals');
		expect(session.signOutForRequest).toHaveBeenCalledOnce();
		expect(session.destroy).not.toHaveBeenCalled();
	});
});

describe('goals actions', () => {
	test('has the actions of the plan and no bulk edit', () => {
		expect(Object.keys(actions).toSorted()).toEqual([
			'closeMonth',
			'confirmIncome',
			'correctBalance',
			'deleteCost',
			'emailWorkbook',
			'order',
			'saveCost',
			'saveTry',
			'status'
		]);
	});
});
