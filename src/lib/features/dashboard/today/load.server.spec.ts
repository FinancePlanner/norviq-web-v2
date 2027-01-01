import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// config() reads every key; a Proxy answers undefined (the default) for all but these.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://api.test', PUBLIC_API_TOKEN: 'public-token' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

import type { RequestEvent } from '@sveltejs/kit';
import { translator } from '#lib/i18n/index.js';
import { loadTodayGuided, loadTodayViewModel } from './load.server.js';

// The bodies below follow norviq-backend-v2 (origin/main):
// - /v1/portfolios: portfoliomgmt PortfolioPage { items: Portfolio[] }, ids upper-cased (apijson.FormatUUID);
// - /v1/portfolio/summary: portfolio summaryResponse;
// - /v1/portfolio/performance: PortfolioPerformanceResponse (changes.*.percent is a fraction);
// - /v1/reports/overview: expenses reportsOverviewResponse;
// - /v1/budget/snapshots, /v1/stocks, /v1/rebalancing/alerts, /v1/market/earnings-calendar,
//   /v1/activities: bare arrays;
// - /v1/financial-goals/overview: goalplanning Overview (percentComplete is 0–1);
// - /v1/onboarding: identity OnboardingProgress.

const USER = '6F1C2B3A-0000-4000-8000-0000000000AA';
const OTHER = '6F1C2B3A-0000-4000-8000-0000000000BB';
const NOW = new Date('2026-11-20T12:00:00Z');

function portfolio(
	id: string,
	baseCurrency: string,
	over: Partial<{ mode: string; ownerUserId: string; currentUserRole: string }> = {}
) {
	return {
		id,
		ownerUserId: USER,
		name: `Portfolio ${id}`,
		purpose: 'personal',
		ownership: 'individual',
		mode: 'actual',
		baseCurrency,
		isDefault: id === 'P1',
		currentUserRole: 'owner',
		capabilities: { canEdit: true, canInvite: true, canArchive: true },
		createdAt: '2026-01-02T10:00:00Z',
		...over
	};
}

function summary(baseCurrency: string, totalValue: number) {
	return {
		baseCurrency,
		totalValue,
		totalCost: totalValue * 0.9,
		totalGain: totalValue * 0.1,
		totalGainPercent: 11.1,
		dayChange: totalValue * 0.012,
		realizedPnl: 0,
		holdingsCount: 3,
		allocation: [],
		asOf: '2026-11-20T11:59:00Z'
	};
}

interface Backend {
	portfolios: ReturnType<typeof portfolio>[];
	summaries: Record<string, ReturnType<typeof summary> & { unpriced?: string[] }>;
}

type Override = number | 'throw' | ((url: URL) => Response);

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

let calls: URL[] = [];

function stubBackend(backend: Backend, overrides: Record<string, Override> = {}) {
	calls = [];
	const routes: Record<string, (url: URL) => Response> = {
		'/v1/portfolios': () => json({ items: backend.portfolios }),
		'/v1/portfolio/summary': (url) => {
			const s = backend.summaries[url.searchParams.get('portfolioListId') ?? ''];
			return s ? json(s) : json({ error: true, reason: 'Portfolio not found.' }, 404);
		},
		'/v1/portfolio/performance': () =>
			json({
				baseCurrency: 'USD',
				points: [
					{ date: '2026-10-20', value: 9000 },
					{ date: '2026-11-03', value: 9500 },
					{ date: '2026-11-20', value: 10000 }
				],
				range: '1m',
				asOf: '2026-11-20',
				changes: {
					day: {
						percent: 0.004,
						absolute: 40,
						fromDate: '2026-11-19',
						toDate: '2026-11-20',
						basis: 'snapshot'
					}
				}
			}),
		'/v1/reports/overview': () =>
			json({
				monthlySummaries: [
					{
						monthStart: '2026-11-01',
						planned: 2000,
						actual: 1500,
						salary: 3000,
						myPlanned: 2000,
						partnerPlanned: 0,
						myActual: 1500,
						partnerActual: 0,
						pillarActuals: {},
						pillarPlans: {},
						myPillarActuals: {},
						partnerPillarActuals: {},
						myPillarPlans: {},
						partnerPillarPlans: {}
					}
				]
			}),
		'/v1/budget/snapshots': () =>
			json([
				{
					id: 'S1',
					monthStart: '2026-11-01',
					netSalary: 3000,
					targetShares: {},
					currencyCode: 'eur',
					categoryDriftThreshold: 0.1,
					totalDriftThreshold: 0.1,
					alertsEnabled: true,
					alertOnUnbudgeted: false,
					revision: 1
				}
			]),
		'/v1/financial-goals/overview': () =>
			json({
				items: [
					{
						id: 'G1',
						goal: { id: 'G1', name: 'House', targetAmount: 30000 },
						progress: {
							goalId: 'G1',
							currency: 'EUR',
							currentValue: 13000,
							targetAmount: 30000,
							percentComplete: 0.4333333333333333,
							driftState: 'behind'
						}
					}
				],
				activeGoalCount: 1,
				isPro: false,
				totalCurrentValue: 13000,
				totalTargetAmount: 30000,
				activeGoalLimit: 1
			}),
		'/v1/rebalancing/alerts': () =>
			json([
				{
					id: 'A1',
					portfolioId: 'P1',
					modelId: 'M1',
					scopeId: 'P1',
					scopeName: 'Core',
					driftBasisPoints: -620,
					thresholdBasisPoints: 500,
					status: 'open',
					triggeredAt: '2026-11-19T08:00:00Z'
				}
			]),
		'/v1/stocks': () =>
			json([
				{
					id: 'ST1',
					symbol: 'aapl',
					shares: 3,
					buyPrice: 150,
					buyDate: '2025-01-02',
					category: 'growth',
					createdAt: '2025-01-02T10:00:00Z'
				},
				{
					id: 'ST2',
					symbol: 'MSFT',
					shares: 1,
					buyPrice: 300,
					buyDate: '2025-01-02',
					category: 'growth',
					createdAt: '2025-01-02T10:00:00Z'
				}
			]),
		'/v1/market/earnings-calendar': () =>
			json([
				earnings('AAPL', '2026-11-20'),
				earnings('NVDA', '2026-11-21'),
				earnings('TSLA', '2026-11-24'),
				earnings('MSFT', '2026-11-27')
			]),
		'/v1/activities': () =>
			json([
				{
					id: 'AC1',
					userId: USER,
					type: 'stock_added',
					title: 'Added AAPL',
					subtitle: '3 shares',
					isGrowth: true,
					symbol: 'chart.line.uptrend.xyaxis',
					createdAt: '2026-11-20T09:00:00Z'
				}
			]),
		'/v1/onboarding': () =>
			json({
				funnelStep: 'done',
				funnelCompletedAt: '2026-01-02T10:00:00Z',
				addHoldingCompleted: true,
				setBudgetCompleted: true,
				setGoalCompleted: false
			}),
		'/v1/market/brief': () => json({ error: true, reason: 'Not found' }, 404)
	};
	const respond = (url: URL): Response => {
		const o = overrides[url.pathname];
		if (o === 'throw') throw new TypeError('fetch failed');
		if (typeof o === 'number') return json({ error: true, reason: 'nope' }, o);
		if (typeof o === 'function') return o(url);
		const route = routes[url.pathname];
		if (!route) throw new Error(`unexpected backend call ${url.pathname}`);
		return route(url);
	};
	const fetchMock = vi.fn<typeof fetch>((input) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		calls.push(url);
		try {
			return Promise.resolve(respond(url));
		} catch (err) {
			return Promise.reject(err instanceof Error ? err : new Error(String(err)));
		}
	});
	vi.stubGlobal('fetch', fetchMock);
}

function earnings(symbol: string, date: string) {
	return { symbol, date, epsEstimated: 1.2, hasTranscript: false, beatStreak: 0, missStreak: 0 };
}

function event(userId = USER): RequestEvent {
	const flags: Record<string, unknown> = {};
	const url = 'https://www.norviq.org/dashboard';
	return {
		url: new URL(url),
		request: new Request(url),
		getClientAddress: () => '203.0.113.7',
		locals: {
			locale: 'en',
			t: translator('en'),
			session: {
				accessToken: 'token',
				auth: { userId, username: 'ana' },
				data: { flags },
				get: (k: string) => flags[k],
				getString: (k: string) => {
					const v = flags[k];
					return typeof v === 'string' ? v : undefined;
				},
				set: (k: string, v: unknown) => {
					flags[k] = v;
					return Promise.resolve();
				},
				remove: (...ks: string[]) => {
					for (const k of ks) delete flags[k];
					return Promise.resolve();
				},
				save: () => Promise.resolve()
			}
		}
	} as unknown as RequestEvent;
}

const eurAccount: Backend = {
	portfolios: [portfolio('P1', 'EUR'), portfolio('P2', 'EUR')],
	summaries: { P1: summary('EUR', 6000), P2: summary('EUR', 4500.5) }
};

const summaryCalls = () =>
	calls
		.filter((u) => u.pathname === '/v1/portfolio/summary')
		.map((u) => u.searchParams.get('portfolioListId'));

const load = (e = event()) => loadTodayViewModel(e, NOW);

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('portfolios (C1: /v1/portfolios is { items })', () => {
	it('unwraps .items for the summaries fan-out and the account currency', async () => {
		stubBackend(eurAccount);
		const vm = await load();
		expect(summaryCalls()).toEqual(['P1', 'P2']);
		expect(vm.hero.state).toBe('ok');
		expect(vm.hero.total).toEqual({ value: 10500.5, currency: 'EUR' });
	});

	it('carries the symbols a summary could not price', async () => {
		stubBackend({
			...eurAccount,
			summaries: {
				...eurAccount.summaries,
				P2: { ...summary('EUR', 4500.5), unpriced: ['BND'] }
			}
		});
		const { hero } = await load();
		expect(hero.note).toBe('Without BND: it has no price right now');
		expect(hero.delta).toBeNull();
	});

	it('shows per-currency subtotals for an EUR + USD account', async () => {
		stubBackend({
			portfolios: [portfolio('P1', 'EUR'), portfolio('P2', 'USD')],
			summaries: { P1: summary('EUR', 6000), P2: summary('USD', 3000) }
		});
		const { hero } = await load();
		expect(hero.state).toBe('mixed');
		expect(hero.subtotals).toEqual([
			{ value: 6000, currency: 'EUR' },
			{ value: 3000, currency: 'USD' }
		]);
	});
});

describe('which portfolios count (I4: owned, actual, not archived)', () => {
	it('a hypothetical USD clone and a shared USD portfolio leave an EUR account single-currency', async () => {
		stubBackend({
			portfolios: [
				portfolio('P1', 'EUR'),
				portfolio('CLONE', 'USD', { mode: 'hypothetical' }),
				portfolio('SHARED', 'USD', { ownerUserId: OTHER, currentUserRole: 'owner' })
			],
			summaries: {
				P1: summary('EUR', 6000),
				CLONE: summary('USD', 99999),
				SHARED: summary('USD', 77777)
			}
		});
		const { hero } = await load();
		expect(hero.state).toBe('ok');
		expect(hero.subtotals).toEqual([]);
		expect(hero.total?.currency).toBe('EUR');
		expect(summaryCalls()).toEqual(['P1']);
	});

	it('matches the owner id case-insensitively', async () => {
		stubBackend(eurAccount);
		await load(event(USER.toLowerCase()));
		expect(summaryCalls()).toEqual(['P1', 'P2']);
	});

	it('leaves out an archived portfolio, should the list ever carry one', async () => {
		stubBackend({
			portfolios: [
				portfolio('P1', 'EUR'),
				{ ...portfolio('OLD', 'USD'), archivedAt: '2026-05-01T00:00:00Z' } as ReturnType<
					typeof portfolio
				>
			],
			summaries: { P1: summary('EUR', 6000), OLD: summary('USD', 1) }
		});
		const { hero } = await load();
		expect(hero.state).toBe('ok');
		expect(summaryCalls()).toEqual(['P1']);
	});
});

describe('summaries', () => {
	const many = (n: number): Backend => {
		const portfolios = Array.from({ length: n }, (_, i) => portfolio(`P${i + 1}`, 'EUR'));
		return {
			portfolios,
			summaries: Object.fromEntries(portfolios.map((p) => [p.id, summary('EUR', 1000)]))
		};
	};

	it('fetches all 10 summaries at the cap', async () => {
		stubBackend(many(10));
		await load();
		expect(summaryCalls()).toHaveLength(10);
	});

	it('fetches none beyond 10 portfolios; the hero uses the snapshot series', async () => {
		stubBackend(many(11));
		const { hero } = await load();
		expect(summaryCalls()).toEqual([]);
		expect(hero.total).toEqual({ value: 10000, currency: 'EUR' });
	});

	it('counts only owned actual portfolios towards the cap', async () => {
		const b = many(10);
		b.portfolios.push(portfolio('CLONE', 'EUR', { mode: 'hypothetical' }));
		stubBackend(b);
		await load();
		expect(summaryCalls()).toHaveLength(10);
	});

	it('is all or nothing: one failed summary drops every subtotal', async () => {
		stubBackend(
			{
				portfolios: [portfolio('P1', 'EUR'), portfolio('P2', 'USD')],
				summaries: { P1: summary('EUR', 6000), P2: summary('USD', 3000) }
			},
			{
				'/v1/portfolio/summary': (url) =>
					url.searchParams.get('portfolioListId') === 'P2'
						? json({ error: true }, 500)
						: json(summary('EUR', 6000))
			}
		);
		const { hero } = await load();
		expect(hero.state).toBe('error');
		expect(hero.subtotals).toEqual([]);
	});
});

describe('earnings', () => {
	it('asks for today..today+7 and keeps only held symbols, +7 included', async () => {
		stubBackend(eurAccount);
		const vm = await load();
		const q = calls.find((u) => u.pathname === '/v1/market/earnings-calendar')!.searchParams;
		expect(q.get('from')).toBe('2026-11-20');
		expect(q.get('to')).toBe('2026-11-27');
		expect(vm.focusInput.earnings).toEqual([
			{ symbol: 'AAPL', date: '2026-11-20' },
			{ symbol: 'MSFT', date: '2026-11-27' }
		]);
	});

	it('never passes the market-wide calendar to the page', async () => {
		stubBackend(eurAccount);
		const out = JSON.stringify(await load());
		expect(out).not.toContain('NVDA');
		expect(out).not.toContain('TSLA');
	});
});

describe('goals (I1)', () => {
	it('carries percentComplete as the 0–1 fraction the backend sends', async () => {
		stubBackend(eurAccount);
		const { goals } = await load();
		expect(goals.rows[0].fraction).toBeCloseTo(0.4333, 4);
	});
});

describe('setup (I3)', () => {
	it('passes the loaded progress through', async () => {
		stubBackend(eurAccount);
		const { focusInput } = await load();
		expect(focusInput.setup).toEqual({
			cardVisible: true,
			done: ['add_holding', 'set_budget'],
			order: ['add_holding', 'set_budget', 'set_goal']
		});
	});

	it("carries the server's guided-start order, so the setup item names the card's next step", async () => {
		stubBackend(eurAccount, {
			'/v1/onboarding': () =>
				json({
					funnelStep: 'done',
					funnelCompletedAt: '2026-01-02T10:00:00Z',
					addHoldingCompleted: false,
					setBudgetCompleted: true,
					setGoalCompleted: false,
					guidedStartOrder: ['set_budget', 'set_goal', 'add_holding']
				})
		});
		const { focusInput } = await load();
		expect(focusInput.setup?.order).toEqual(['set_budget', 'set_goal', 'add_holding']);
	});

	it.each([500, 'throw' as const])(
		'is unknown when /v1/onboarding fails (%s): no setup item, no card',
		async (failure) => {
			stubBackend(eurAccount, { '/v1/onboarding': failure });
			const e = event();
			const guided = loadTodayGuided(e);
			const vm = await loadTodayViewModel(e, NOW, guided);
			expect(vm.focusInput.setup).toBeNull();
			expect((await guided).card.visible).toBe(false);
		}
	);

	it('is unknown when the guided read itself rejects', async () => {
		stubBackend(eurAccount);
		const vm = await loadTodayViewModel(event(), NOW, Promise.reject(new Error('boom')));
		expect(vm.focusInput.setup).toBeNull();
	});
});

describe('one fetch failing on its own', () => {
	// Each section's state, so one assertion shows that only the failed fetch's
	// section changed and every other one still rendered.
	const sections = (vm: Awaited<ReturnType<typeof load>>) => ({
		hero: vm.hero.state,
		spending: vm.spending.state,
		spendingCurrency: vm.spending.currency,
		goals: vm.goals.state,
		activity: vm.activity.state,
		alerts: vm.focusInput.alerts.length,
		heldSymbols: vm.focusInput.heldSymbols.length,
		earnings: vm.focusInput.earnings.length,
		setupKnown: vm.focusInput.setup !== null
	});
	const healthy: ReturnType<typeof sections> = {
		hero: 'ok',
		spending: 'ok',
		spendingCurrency: 'EUR',
		goals: 'ok',
		activity: 'ok',
		alerts: 1,
		heldSymbols: 2,
		earnings: 2,
		setupKnown: true
	};
	const failures: [string, Partial<typeof healthy>][] = [
		['/v1/portfolios', { hero: 'error' }],
		['/v1/portfolio/performance', { hero: 'error' }],
		['/v1/reports/overview', { spending: 'error' }],
		['/v1/budget/snapshots', { spendingCurrency: null }],
		['/v1/financial-goals/overview', { goals: 'error' }],
		['/v1/rebalancing/alerts', { alerts: 0 }],
		['/v1/stocks', { heldSymbols: 0, earnings: 0 }],
		['/v1/market/earnings-calendar', { earnings: 0 }],
		['/v1/activities', { activity: 'error' }],
		['/v1/onboarding', { setupKnown: false }]
	];
	const cases = failures.flatMap(([path, changed]) =>
		([503, 'throw'] as const).map((failure) => ({ path, failure, changed }))
	);

	it('all sections render when nothing fails', async () => {
		stubBackend(eurAccount);
		expect(sections(await load())).toEqual(healthy);
	});

	it.each(cases)(
		'$path ($failure): only its section degrades',
		async ({ path, failure, changed }) => {
			stubBackend(eurAccount, { [path]: failure });
			expect(sections(await load())).toEqual({ ...healthy, ...changed });
		}
	);
});

describe('the reports of the free plan', () => {
	const refused = (over: object) => () =>
		json(
			{ code: 'upgrade_required', feature: 'report_generations', limit: 3, used: 3, ...over },
			403
		);

	it('are used up, which is no failure', async () => {
		stubBackend(eurAccount, { '/v1/reports/overview': refused({}) });
		expect((await load()).spending).toMatchObject({
			state: 'used-up',
			usedUp: expect.stringContaining('December 2026') as string
		});
	});

	it.each([{ feature: 'other' }, { limit: null }, { code: 'forbidden' }])(
		'and another refusal still is one: %o',
		async (over) => {
			stubBackend(eurAccount, { '/v1/reports/overview': refused(over) });
			expect((await load()).spending.state).toBe('error');
		}
	);
});

// The brief is cached per isolate, so each case loads a fresh module.
async function loadFresh(overrides: Record<string, Override>) {
	vi.resetModules();
	const fresh = await import('./load.server.js');
	stubBackend(eurAccount, overrides);
	return fresh.loadTodayViewModel(event(), NOW);
}

describe('market brief', () => {
	const brief = () =>
		json({
			enabled: true,
			slot: 'evening',
			tradingDate: '2026-11-19',
			generatedAt: '2026-11-19T22:30:00Z',
			degraded: false,
			greeting: 'Here is how markets closed.',
			groups: [],
			items: [{ kind: 'story', text: 'Stocks closed lower.', tickers: [], sourceUrl: null }]
		});

	it('adds the first story to the summary when the brief loads', async () => {
		const vm = await loadFresh({ '/v1/market/brief': () => brief() });
		expect(vm.summary).toContain('Stocks closed lower.');
	});

	it.each([503, 'throw'] as const)(
		'drops only the brief clause when the brief fails (%s)',
		async (failure) => {
			const vm = await loadFresh({ '/v1/market/brief': failure });
			// The summaries' 126 on 10,374.50 at the previous close, not the recorded 0.4%.
			expect(vm.summary).toBe('Your portfolio rose 1.2% today.');
			expect([vm.hero.state, vm.spending.state, vm.goals.state, vm.activity.state]).toEqual([
				'ok',
				'ok',
				'ok',
				'ok'
			]);
		}
	);
});

describe('subrequests', () => {
	it('makes at most 20 for 8 portfolios on a cold isolate', async () => {
		vi.resetModules();
		const fresh = await import('./load.server.js');
		const portfolios = Array.from({ length: 8 }, (_, i) => portfolio(`P${i + 1}`, 'EUR'));
		stubBackend({
			portfolios,
			summaries: Object.fromEntries(portfolios.map((p) => [p.id, summary('EUR', 1000)]))
		});
		await fresh.loadTodayViewModel(event(), NOW);
		expect(calls.some((u) => u.pathname === '/v1/market/brief')).toBe(true);
		expect(calls.length).toBeLessThanOrEqual(20);
		expect(calls.length).toBe(19);
	});
});
