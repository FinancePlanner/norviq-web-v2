import { isHttpError, type RequestEvent } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QueryHarness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import { load as overviewRoute } from '../../../routes/(app)/portfolio/[symbol]/+page.server.js';
import { load as tabRoute } from '../../../routes/(app)/portfolio/[symbol]/[tab]/+page.server.js';
import DetailPage from './DetailPage.svelte';

// config() reads every key; a Proxy answers undefined (the default) for all but these.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://backend.test' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/portfolio/acme') }
}));
vi.mock('$app/navigation', () => ({
	goto: vi.fn<() => void>(),
	invalidateAll: vi.fn<() => void>()
}));
vi.mock('$app/forms', () => ({ enhance: vi.fn<() => void>() }));

type Plan = 'free' | 'pro' | 'unknown';

const BILLING = '/v1/billing/me';
/** Enough for every request that waits for the answer of another; the rest is a 404. */
const answers: Record<string, unknown> = {
	'/v1/stocks': [],
	'/v1/stocks/ACME/insights': {
		peers: [{ symbol: 'PEER', companyName: 'Peer' }],
		projectionScenarios: [{ kind: 'base', years: [] }]
	},
	'/v1/market/compare': [{ symbol: 'ACME' }, { symbol: 'PEER' }],
	'/v1/insights/tickers/ACME/sentiment': {
		symbol: 'ACME',
		aggregate: { label: 'bullish', postCount: 1 },
		posts: [{ text: 'A post', sentimentLabel: 'bullish' }]
	},
	'/v1/insights/sentiment/symbols': {
		symbols: {
			ACME: { label: 'bullish', score: 0.4, postCount: 3, asOfDate: '2026-12-30', sourceCounts: {} }
		}
	}
};

let asked: string[] = [];
const requests = () => [...new Set(asked)].toSorted();

beforeEach(() => {
	asked = [];
	vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

/** What the address answers, what it asks the API for, and the lock on the page. */
async function open(plan: Plan, tab: string): Promise<Seen> {
	vi.stubGlobal('fetch', (input: URL | Request) => {
		const { pathname } = new URL(input instanceof Request ? input.url : input);
		if (pathname === BILLING)
			return Promise.resolve(
				plan === 'unknown'
					? new Response(null, { status: 503 })
					: Response.json({ isPro: plan === 'pro', features: [] })
			);
		asked.push(pathname);
		const answer = answers[pathname];
		return Promise.resolve(
			answer === undefined ? new Response(null, { status: 404 }) : Response.json(answer)
		);
	});
	const event = {
		params: { symbol: 'acme', tab },
		url: new URL('http://x/portfolio/acme' + (tab && '/' + tab)),
		request: new Request('http://x/'),
		getClientAddress: () => '192.0.2.1',
		locals: { locale: 'en', session: { accessToken: 'token' } },
		parent: () => Promise.resolve({ isPro: plan === 'pro', billingUnknown: plan === 'unknown' })
	} as unknown as RequestEvent;
	const route = (tab === '' ? overviewRoute : tabRoute) as (
		event: RequestEvent
	) => Promise<Record<string, unknown>>;
	try {
		const data = await route(event);
		await data.series;
		const { body } = render(QueryHarness, { props: { Page: DetailPage, props: data } });
		const lock = /<h2 class="pro-gate-title">(.*?)<\/h2>/.exec(body);
		return { status: 200, asks: requests(), lock: lock?.[1] ?? null };
	} catch (err) {
		if (!isHttpError(err)) throw err;
		return { status: err.status, asks: requests(), lock: err.body.proGate ?? null };
	}
}

/** What the page asks for on every tab. */
const PAGE = [
	'/v1/market/details',
	'/v1/market/profile/ACME',
	'/v1/market/returns/ACME',
	'/v1/stocks',
	'/v1/stocks/symbol/ACME/valuation',
	'/v1/targets'
];
/** What it asks for as well, unless the account is known to be free. */
const DEPTH = ['/v1/market/basic-financials/ACME', '/v1/market/grades-consensus/ACME'];

interface Seen {
	status: number;
	/** Without PAGE and DEPTH. */
	asks: string[];
	/** The feature named on the lock, null without one. */
	lock: string | null;
}
const open200 = (...asks: string[]): Seen => ({ status: 200, asks, lock: null });
/** The page is there, with a lock over the tab. */
const locked = (lock: string): Seen => ({ status: 200, asks: [], lock });
/** The whole address answers with the lock, and asks the API for nothing. */
const refused = (lock: string): Seen => ({ status: 402, asks: [], lock });

const fundamentals = refused('Stock fundamentals');

/** What each tab shows per plan. */
const TABS: Record<string, Record<Plan, Seen>> = {
	chart: same(open200('/v1/market/history')),
	'': same(open200('/v1/market/price-chart/ACME', '/v1/market/technicals/ACME')),
	cadence: same(open200('/v1/cadence/zones/ACME')),
	builder: proOnly(fundamentals, '/v1/market/chart-builder/metrics'),
	statements: proOnly(
		fundamentals,
		'/v1/market/balance-sheet-statement/ACME',
		'/v1/market/cash-flow-statement/ACME',
		'/v1/market/ratios/ACME'
	),
	analysis: proOnly(
		fundamentals,
		'/v1/market/analysis/ACME',
		'/v1/market/analyst-estimates/ACME',
		'/v1/market/financial-growth/ACME',
		'/v1/market/ratios-ttm/ACME'
	),
	forecast: proOnly(fundamentals, '/v1/stocks/ACME/insights'),
	compare: proOnly(
		refused('Peer comparison'),
		'/v1/market/compare',
		'/v1/market/history',
		'/v1/market/profile/PEER',
		'/v1/stocks/ACME/insights'
	),
	news: same(open200('/v1/market/news')),
	sentiment: proOnly(
		locked('Sentiment'),
		'/v1/insights/sentiment/history/ACME',
		'/v1/insights/sentiment/symbols',
		'/v1/insights/tickers/ACME/sentiment'
	),
	earnings: proOnly(
		refused('Earnings'),
		'/v1/market/earnings/ACME',
		'/v1/market/income-statement/ACME'
	),
	ownership: proOnly(
		fundamentals,
		'/v1/market/congress/ACME',
		'/v1/market/insider/ACME',
		'/v1/market/institutional/ACME'
	)
};

function same(seen: Seen): Record<Plan, Seen> {
	return { free: seen, pro: seen, unknown: seen };
}
/** An unknown plan has had the lock of a free one. */
function proOnly(lock: Seen, ...asks: string[]): Record<Plan, Seen> {
	return { free: lock, pro: open200(...asks), unknown: lock };
}

function expected(seen: Seen, plan: Plan) {
	const page = seen.status === 200 ? [...PAGE, ...(plan === 'free' ? [] : DEPTH)] : [];
	return { ...seen, asks: [...page, ...seen.asks].toSorted() };
}

describe('what each tab shows', () => {
	it.each(
		Object.entries(TABS).flatMap(([tab, plans]) =>
			(['free', 'pro', 'unknown'] as const).map((plan) => ({ tab, plan, seen: plans[plan] }))
		)
	)('“$tab” with a $plan plan', async ({ tab, plan, seen }) => {
		expect(await open(plan, tab)).toEqual(expected(seen, plan));
	});
});
