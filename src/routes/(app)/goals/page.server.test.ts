import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { GoalsPageViewModel } from '#lib/features/dashboard/goals/types.js';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason: string,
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

const goal = (id: string, status: string) => ({ id, name: 'Goal ' + id, status });
const overview = {
	items: [{ id: 'g1', goal: goal('g1', 'active'), progress: {} }],
	totalCurrentValue: 0,
	totalTargetAmount: 0,
	activeGoalCount: 1,
	isPro: true
};

async function loadPage(list: () => Promise<unknown>) {
	apiJSON.mockImplementation((_e, _m, path) => {
		if (path === '/v1/financial-goals/overview') return Promise.resolve(overview);
		if (path === '/v1/financial-goals') return list();
		return Promise.resolve([]);
	});
	const event = { url: new URL('http://x/goals') } as unknown as Parameters<typeof load>[0];
	return ((await load(event)) as { vm: GoalsPageViewModel }).vm;
}

/** Where the action redirects to, as its query. */
async function bulk(...fields: [string, string][]): Promise<URLSearchParams> {
	const body = new FormData();
	for (const [name, value] of fields) body.append(name, value);
	const request = new Request('http://x/goals', { method: 'POST', body });
	try {
		await actions.bulk({ request } as unknown as Parameters<typeof actions.bulk>[0]);
	} catch (thrown) {
		return new URL((thrown as { location: string }).location, 'http://x').searchParams;
	}
	throw new Error('the action did not redirect');
}

beforeEach(() => {
	apiJSON.mockReset();
});

describe('goals load', () => {
	test('lists paused goals, which the overview leaves out', async () => {
		const vm = await loadPage(() =>
			Promise.resolve([
				goal('g1', 'active'),
				goal('g2', 'paused'),
				goal('g3', 'completed'),
				goal('g4', 'archived')
			])
		);
		expect(vm.paused?.map((g) => g.id)).toEqual(['g2']);
		expect(vm.overview.items).toHaveLength(1);
	});

	test('a failed list is told apart from having no paused goals', async () => {
		const vm = await loadPage(() => Promise.reject(new FakeAPIError(503, '')));
		expect(vm.paused).toBeNull();
		expect(vm.errorMessage).toBe('');
	});
});

describe('goals bulk action', () => {
	test.each(['paused', 'active'])('sends the selected goals as %s', async (status) => {
		apiJSON.mockResolvedValue([]);
		const query = await bulk(['goalId', 'g1'], ['goalId', 'g2'], ['status', status]);
		expect(apiJSON.mock.calls[0].slice(1)).toEqual([
			'PATCH',
			'/v1/financial-goals/bulk',
			{ goalIds: ['g1', 'g2'], status }
		]);
		expect(query.get('notice')).toBe('Selected goals updated.');
	});

	test('nothing selected calls nothing', async () => {
		expect((await bulk(['status', 'paused'])).get('error')).toBe(
			'Select at least one financial goal.'
		);
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test('the free limit reads as a sentence, not as backend jargon', async () => {
		apiJSON.mockRejectedValue(
			new FakeAPIError(
				403,
				'Upgrade required. feature=goal_planning plan=free limit=1 current=2',
				'upgrade_required'
			)
		);
		expect((await bulk(['goalId', 'g2'], ['status', 'active'])).get('error')).toBe(
			'Free includes two active goals. Pause one before you activate another, or upgrade to Pro.'
		);
	});
});
