import { existsSync } from 'node:fs';
import { isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QueryHarness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import { translate } from '#lib/i18n/index.js';
import { oldStockTab, stockDetailTabs } from '#lib/nav.js';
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

type Route = (event: RequestEvent) => Promise<Record<string, unknown>>;

/** What the address loads for this plan. */
function load(plan: Plan, tab: string, symbol = 'acme', search = '') {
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
		params: { symbol, tab },
		url: new URL(`http://x/portfolio/${symbol}${tab && '/' + tab}${search}`),
		request: new Request('http://x/'),
		getClientAddress: () => '192.0.2.1',
		locals: { locale: 'en', session: { accessToken: 'token' } },
		parent: () => Promise.resolve({ isPro: plan === 'pro', billingUnknown: plan === 'unknown' })
	} as unknown as RequestEvent;
	return ((tab === '' ? overviewRoute : tabRoute) as Route)(event);
}

/** The page of the address, as HTML. */
async function html(plan: Plan, tab: string) {
	const data = await load(plan, tab);
	await data.series;
	return render(QueryHarness, { props: { Page: DetailPage, props: data } }).body;
}

/** What the address answers, what it asks the API for, and the lock on the page. */
async function open(plan: Plan, tab: string): Promise<Seen> {
	try {
		const lock = /<h2 class="pro-gate-title">(.*?)<\/h2>/.exec(await html(plan, tab));
		return { status: 200, asks: requests(), lock: lock?.[1] ?? null };
	} catch (err) {
		if (!isHttpError(err)) throw err;
		return { status: err.status, asks: requests(), lock: err.body.proGate ?? null };
	}
}

/** Where an address sends the reader. */
async function moved(plan: Plan, tab: string, symbol?: string, search?: string) {
	try {
		await load(plan, tab, symbol, search);
	} catch (err) {
		if (isRedirect(err)) return { status: err.status, location: err.location };
		throw err;
	}
	return null;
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

/** What each tab showed per plan when there were twelve. The eight of today are made of them. */
const TWELVE: Record<string, Record<Plan, Seen>> = {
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

/** The tabs of today, each with the old ones it is made of. */
const EIGHT: Record<string, string[]> = {
	'': [''],
	cadence: ['cadence'],
	financials: ['builder', 'statements'],
	valuation: ['analysis', 'forecast'],
	earnings: ['earnings'],
	news: ['news', 'sentiment'],
	ownership: ['ownership'],
	compare: ['compare']
};

/** The parts under one another: every request and every lock stays with its part. */
function joined(parts: Seen[]): Seen {
	return {
		status: parts[0].status,
		asks: parts.flatMap((part) => part.asks),
		lock: parts.find((part) => part.lock !== null)?.lock ?? null
	};
}

describe('what each tab shows', () => {
	it.each(
		Object.entries(EIGHT).flatMap(([tab, parts]) =>
			(['free', 'pro'] as const).map((plan) => [tab, plan, parts] as const)
		)
	)('“%s” with a %s plan is what the old %j showed', async (tab, plan, parts) => {
		const before = joined(parts.map((part) => TWELVE[part][plan]));
		expect(await open(plan, tab)).toEqual(expected(before, plan));
	});

	it.each(Object.keys(EIGHT).filter((tab) => tab !== 'news'))(
		'“%s” with an unknown plan is what it was',
		async (tab) => {
			const before = joined(EIGHT[tab].map((part) => TWELVE[part].unknown));
			expect(await open('unknown', tab)).toEqual(expected(before, 'unknown'));
		}
	);

	it('does not lock the news of an unknown plan: the API decides on the sentiment', async () => {
		const parts = joined([TWELVE.news.pro, TWELVE.sentiment.pro]);
		expect(await open('unknown', 'news')).toEqual(expected(parts, 'unknown'));
	});

	it.each([
		['financials', 'pro', ['charts', 'statements']],
		['valuation', 'pro', ['analysis', 'forecast']],
		['news', 'pro', ['sentiment']],
		['news', 'free', ['sentiment']]
	] as const)('“%s” has the places the old addresses point to (%s)', async (tab, plan, ids) => {
		const body = await html(plan, tab);
		for (const id of ids) expect(body.split(`id="${id}"`)).toHaveLength(2);
	});

	it('locks the sentiment alone, and shows a free account the news', async () => {
		answers['/v1/market/news'] = [{ title: 'A headline', date: '', url: '' }];
		try {
			const [before, after] = (await html('free', 'news')).split('id="sentiment"');
			expect(before).toContain('A headline');
			expect(before).not.toContain('pro-gate');
			expect(after).toContain('pro-gate-title');
			expect(after).not.toContain('A post');
		} finally {
			delete answers['/v1/market/news'];
		}
	});

	it('knows no other tab', async () => {
		await expect(load('pro', 'Nonsense')).rejects.toMatchObject({ status: 404 });
	});
});

describe('the row of tabs', () => {
	const tabs = stockDetailTabs('acme');

	it('has eight, in this order', () => {
		expect(tabs.map((tab) => tab.path)).toEqual([
			'/portfolio/acme',
			'/portfolio/acme/cadence',
			'/portfolio/acme/financials',
			'/portfolio/acme/valuation',
			'/portfolio/acme/earnings',
			'/portfolio/acme/news',
			'/portfolio/acme/ownership',
			'/portfolio/acme/compare'
		]);
	});

	it.each([
		['en', 'Overview Cadence Financials Valuation Earnings News Ownership Compare'],
		['pt-PT', 'Visão geral Cadence Financeiro Avaliação Resultados Notícias Titularidade Comparar']
	] as const)('has their names in %s', (locale, names) => {
		expect(tabs.map((tab) => translate(locale, tab.label)).join(' ')).toBe(names);
	});

	it('has no tab at the address of an endpoint, which would answer in its place', () => {
		const route = (tab: string) => `src/routes/(app)/portfolio/[symbol]/${tab}/+server.ts`;
		expect(existsSync(route('quote'))).toBe(true);
		for (const tab of Object.keys(EIGHT).filter(Boolean))
			expect(existsSync(route(tab)), tab).toBe(false);
	});
});

describe('the addresses of the twelve tabs', () => {
	const MOVED = [
		['chart', ''],
		['builder', '/financials', '#charts'],
		['statements', '/financials', '#statements'],
		['analysis', '/valuation', '#analysis'],
		['forecast', '/valuation', '#forecast'],
		['sentiment', '/news', '#sentiment']
	];

	// The free account shows that the redirect comes before the lock.
	it.each(MOVED)('/%s leads to the tab that has it now', async (old, tab, hash = '') => {
		const query = '?portfolio=22222222-2222-4222-8222-2222222222aa&range=1Y&peer=AMD&filing=q%201';
		for (const plan of ['free', 'pro', 'unknown'] as const) {
			expect(await moved(plan, old)).toEqual({
				status: 308,
				location: `/portfolio/acme${tab}${hash}`
			});
			expect(await moved(plan, old, 'Brk.B', query)).toEqual({
				status: 308,
				location: `/portfolio/Brk.B${tab}${query}${hash}`
			});
		}
		expect(asked).toEqual([]);
	});

	it('keeps a symbol that has to be escaped in an address', async () => {
		expect(await moved('free', 'chart', '^GSPC')).toEqual({
			status: 308,
			location: '/portfolio/%5EGSPC'
		});
	});

	it('reads the old name as the page did: in any case', () => {
		expect(oldStockTab('Builder')).toEqual({ tab: 'financials', hash: '#charts' });
	});

	it('leaves the tabs of today and names it does not know alone', () => {
		for (const tab of [...Object.keys(EIGHT), 'overview', 'nonsense', 'constructor'])
			expect(oldStockTab(tab)).toBeNull();
	});
});
