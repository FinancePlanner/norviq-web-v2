import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/guards.js', () => ({ requireFeature: vi.fn<() => void>() }));
vi.mock('#lib/server/app-context.js', () => ({
	loadBillingContext: vi.fn<() => Promise<object>>().mockResolvedValue({})
}));
vi.mock('#lib/features/portfolio/workspace/pilots.server.js', async (original) => ({
	...(await original()),
	pilotsEnabled: vi.fn<() => Promise<boolean>>().mockResolvedValue(false)
}));
// The list failing ends the load early, with the zone already on it.
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original()),
	apiJSON: vi.fn<() => Promise<never>>().mockRejectedValue(new Error('offline'))
}));
vi.mock('#lib/features/portfolio/automation/rebalancing.server.js', async (original) => ({
	...(await original()),
	loadRebalancingViewModel: vi.fn<() => Promise<object>>().mockResolvedValue({})
}));
vi.mock('#lib/features/portfolio/automation/rules.server.js', async (original) => ({
	...(await original()),
	loadRulesVM: vi.fn<() => Promise<object>>().mockResolvedValue({})
}));

const event = (zone: string | undefined) =>
	({
		cookies: { get: (name: string) => (name === 'tz' ? zone : undefined) },
		url: new URL('http://localhost/'),
		locals: {}
	}) as never;

// The page writes its times on this clock, on the server and in the browser alike.
describe.each([
	['Rebalancing', () => import('../portfolio/rebalancing/+page.server.js')],
	['Rebalancing rules', () => import('../portfolio/rebalancing-rules/+page.server.js')],
	['Portfolios', () => import('./+page.server.js')]
])('%s', (_, route) => {
	it.each([
		['America/New_York', 'America/New_York'],
		['Nowhere/Else', 'UTC'],
		[undefined, 'UTC']
	])('hands the page the zone for %s', async (cookie, zone) => {
		const { load } = await route();
		expect(await load(event(cookie))).toMatchObject({ timezone: zone });
	});
});
