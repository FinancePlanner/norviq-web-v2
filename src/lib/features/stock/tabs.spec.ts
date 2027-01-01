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
const app = vi.hoisted(() => ({ locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		},
		url: new URL('http://x/portfolio/acme')
	}
}));
vi.mock('$app/navigation', () => ({
	goto: vi.fn<() => void>(),
	invalidateAll: vi.fn<() => void>()
}));
vi.mock('$app/forms', () => ({ enhance: vi.fn<() => void>() }));

type Plan = 'free' | 'pro' | 'unknown';

const BILLING = '/v1/billing/me';
/** Enough for every request that waits for the answer of another; the rest is a 404. */
const ANSWERS: Record<string, unknown> = {
	'/v1/stocks': [],
	'/v1/market/profile/ACME': { currency: 'USD' },
	'/v1/market/profile/PEER': { currency: 'USD' },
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

/** What the API answers in a test: a body, or a function that gives the whole answer. */
let answers: Record<string, unknown> = {};

/** Every request, with its query: one sent twice, or for more than before, shows. */
let asked: string[] = [];

beforeEach(() => {
	asked = [];
	answers = { ...ANSWERS };
	app.locale = 'en';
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
		const { pathname, searchParams } = new URL(input instanceof Request ? input.url : input);
		if (pathname === BILLING)
			return Promise.resolve(
				plan === 'unknown'
					? new Response(null, { status: 503 })
					: Response.json({ isPro: plan === 'pro', features: [] })
			);
		const query = [...searchParams].map(([key, value]) => `${key}=${value}`).join('&');
		asked.push(pathname + (query && '?' + query));
		const answer = answers[pathname];
		if (typeof answer === 'function') return Promise.resolve((answer as () => unknown)());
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

const draw = (data: Record<string, unknown>) =>
	render(QueryHarness, { props: { Page: DetailPage, props: data } }).body;

/** The page of the address, as HTML, with the parts that come later. */
async function html(plan: Plan, tab: string) {
	const data = await load(plan, tab);
	await data.series;
	return draw({ ...data, forecast: await data.forecast, sentiment: await data.sentiment });
}

/** An answer without what was asked for. */
const fails = (status: number, code?: string) => () =>
	code
		? Response.json({ error: true, reason: 'No.', code }, { status })
		: new Response(null, { status });
/** What the API says to an account whose plan does not have it. */
const upgrade = fails(403, 'upgrade_required');

const REFUSED = 'This is part of Norviq Pro, and your plan could not be confirmed.';
const FAILED = 'This part did not load.';

/** What the address answers, what it asks the API for, and the lock on the page. */
async function open(plan: Plan, tab: string): Promise<Seen> {
	try {
		const lock = /<h2 class="pro-gate-title">(.*?)<\/h2>/.exec(await html(plan, tab));
		return { status: 200, asks: asked.toSorted(), lock: lock?.[1] ?? null };
	} catch (err) {
		if (!isHttpError(err)) throw err;
		return { status: err.status, asks: asked.toSorted(), lock: err.body.proGate ?? null };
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
	'/v1/market/details?symbol=ACME',
	'/v1/market/profile/ACME',
	'/v1/market/returns/ACME',
	'/v1/stocks?limit=200',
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

/** What each of the twelve tabs there were shows per plan. The eight of today are made of them. */
const TWELVE: Record<string, Record<Plan, Seen>> = {
	chart: same(open200('/v1/market/history?symbol=ACME')),
	'': same(open200('/v1/market/price-chart/ACME?range=5Y', '/v1/market/technicals/ACME')),
	cadence: same(open200('/v1/cadence/zones/ACME')),
	builder: proOnly(fundamentals, '/v1/market/chart-builder/metrics'),
	statements: proOnly(
		fundamentals,
		'/v1/market/balance-sheet-statement/ACME?limit=1&period=annual',
		'/v1/market/cash-flow-statement/ACME?limit=1&period=annual',
		'/v1/market/ratios/ACME?limit=1&period=annual'
	),
	analysis: proOnly(
		fundamentals,
		'/v1/market/analysis/ACME',
		'/v1/market/analyst-estimates/ACME?limit=6&period=annual',
		'/v1/market/financial-growth/ACME?limit=8&period=annual',
		'/v1/market/ratios-ttm/ACME'
	),
	forecast: proOnly(fundamentals, '/v1/stocks/ACME/insights'),
	compare: proOnly(
		refused('Peer comparison'),
		'/v1/market/compare?symbols=ACME,PEER',
		'/v1/market/history?symbol=ACME',
		'/v1/market/profile/PEER',
		'/v1/stocks/ACME/insights'
	),
	news: same(open200('/v1/market/news?symbol=ACME&limit=25')),
	sentiment: proOnly(
		locked('Sentiment'),
		'/v1/insights/sentiment/history/ACME?limit=30',
		'/v1/insights/sentiment/symbols?symbols=ACME',
		'/v1/insights/tickers/ACME/sentiment?days=14&limit=20'
	),
	earnings: proOnly(
		refused('Earnings'),
		'/v1/market/earnings/ACME?limit=12',
		'/v1/market/income-statement/ACME?limit=4&period=quarter'
	),
	ownership: {
		...proOnly(
			fundamentals,
			'/v1/market/congress/ACME',
			'/v1/market/insider/ACME?days=365',
			'/v1/market/institutional/ACME'
		),
		// It waits until the plan is known.
		unknown: open200()
	}
};

function same(seen: Seen): Record<Plan, Seen> {
	return { free: seen, pro: seen, unknown: seen };
}
/** Free accounts are told so without a request. With an unknown plan the API decides. */
function proOnly(lock: Seen, ...asks: string[]): Record<Plan, Seen> {
	return { free: lock, pro: open200(...asks), unknown: open200(...asks) };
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

/** Where the address of an old tab leads to, on a tab of two parts. */
const PLACE: Record<string, string> = {
	builder: 'charts',
	statements: 'statements',
	analysis: 'analysis',
	forecast: 'forecast',
	news: 'headlines',
	sentiment: 'sentiment'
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

	it.each(Object.keys(EIGHT))('“%s” with an unknown plan has no lock', async (tab) => {
		const parts = joined(EIGHT[tab].map((part) => TWELVE[part].unknown));
		expect(await open('unknown', tab)).toEqual(expected(parts, 'unknown'));
		const body = await html('unknown', tab);
		expect(body).not.toContain('pro-gate');
		expect(body).not.toContain('See plans');
	});

	it.each([
		['financials', 'pro', { charts: 'Charts', statements: 'Financial statements' }],
		['valuation', 'pro', { analysis: 'Analysis', forecast: 'Forecast' }],
		['news', 'pro', { headlines: 'Headlines', sentiment: 'Sentiment' }],
		['news', 'free', { headlines: 'Headlines', sentiment: 'Sentiment' }]
	] as const)(
		'“%s” (%s) has a name over each part, where the links lead',
		async (tab, plan, parts) => {
			const body = await html(plan, tab);
			for (const [id, name] of Object.entries(parts)) {
				expect(body.split(`id="${id}"`)).toHaveLength(2);
				expect(heading(body, id)).toBe(name);
			}
		}
	);

	it('locks the sentiment alone, and shows a free account the news', async () => {
		answers['/v1/market/news'] = [{ title: 'A headline', date: '', url: '' }];
		const [before, after] = (await html('free', 'news')).split('id="sentiment"');
		expect(before).toContain('A headline');
		expect(before).not.toContain('pro-gate');
		expect(after).toContain('pro-gate-title');
		expect(after).not.toContain('A post');
	});

	it.each(['Nonsense', 'constructor', 'toString', '__proto__'])(
		'knows no tab “%s”, whatever the plan',
		async (tab) => {
			for (const plan of ['free', 'pro', 'unknown'] as const)
				await expect(load(plan, tab), plan).rejects.toMatchObject({ status: 404 });
		}
	);
});

/** The text of the h2 with this id. */
function heading(body: string, id: string) {
	return new RegExp(`<h2[^>]* id="${id}"[^>]*>([^<]*)</h2>`).exec(body)?.[1];
}

describe('a part that has nothing to show', () => {
	const LATE = '/v1/insights/tickers/ACME/sentiment';

	it.each([
		['financials', ['No balance sheet data']],
		['valuation', ['Analysis unavailable', 'No projections yet']],
		['earnings', ['No earnings on file', 'Income statement data unavailable']],
		['compare', ['Pick a peer']],
		['news', ['No sentiment yet']]
	])('says on “%s” that the API refused it, not that there is no data', async (tab, empty) => {
		for (const ask of (await open('unknown', tab)).asks)
			if (!PAGE.includes(ask) && !ask.startsWith('/v1/market/news'))
				answers[ask.split('?')[0]] = upgrade;
		const body = await html('unknown', tab);
		expect(body).toContain(REFUSED);
		expect(body).toContain('Try again');
		for (const text of empty) expect(body).not.toContain(text);
		expect(body).not.toContain('pro-gate');
	});

	it.each([
		['upgrade_required', upgrade],
		['no code', fails(402)]
	])('asks no more about a sentiment that is refused (%s)', async (_name, refusal) => {
		answers[LATE] = refusal;
		const body = await html('unknown', 'news');
		expect(asked.filter((ask) => ask.includes('sentiment'))).toEqual([`${LATE}?days=14&limit=20`]);
		expect(body.split('id="sentiment"')[1]).toContain(REFUSED);
	});

	it('keeps the ownership closed while the plan is not known, and says why', async () => {
		const body = await html('unknown', 'ownership');
		expect(body).toContain('Ownership opens once your plan is known.');
		expect(body).toContain('Try again');
		expect(body).not.toContain('No ownership filings');
	});

	it('tells a failure from a stock the source has nothing on', async () => {
		const forecast = async (answer: unknown) => {
			answers['/v1/stocks/ACME/insights'] = answer;
			return (await html('pro', 'valuation')).split('id="forecast"')[1];
		};
		expect(await forecast(fails(500))).toContain(FAILED);
		for (const nothing of [fails(404), fails(402, 'payment_required'), {}]) {
			const body = await forecast(nothing);
			expect(body).toContain('No projections yet');
			expect(body).not.toContain(FAILED);
		}
	});

	const BALANCE = '/v1/market/balance-sheet-statement/ACME';
	const CASH = '/v1/market/cash-flow-statement/ACME';
	const RATIOS = '/v1/market/ratios/ACME';
	const STATEMENTS: [name: string, path: string, row: object, empty: string, loaded: string][] = [
		['Balance sheet', BALANCE, { totalAssets: 5 }, 'No balance sheet data', 'Total assets'],
		['Cash flow', CASH, { freeCashFlow: 5 }, 'No cash flow data', 'Free cash flow'],
		['Key ratios', RATIOS, { currentRatio: 5 }, 'No ratio data', 'Current ratio']
	];
	/** The card of each statement. */
	const cards = async (plan: Plan = 'pro') =>
		(await html(plan, 'financials'))
			.split('id="statements"')[1]
			.split('section-card-title')
			.slice(1);
	const onFile = () =>
		STATEMENTS.forEach(([, path, row]) => (answers[path] = [{ date: '2026-01-25', ...row }]));

	it.each(STATEMENTS.map(([name], i) => [name, i] as const))(
		'says it on the card of the statement that did not load: %s',
		async (_name, failed) => {
			onFile();
			for (const [answer, note] of [
				[fails(503), FAILED],
				[upgrade, REFUSED]
			] as const) {
				answers[STATEMENTS[failed][1]] = answer;
				const shown = await cards('unknown');
				expect(shown).toHaveLength(3);
				shown.forEach((card, i) => {
					const [name, , , empty, loaded] = STATEMENTS[i];
					expect(card.includes(note), name).toBe(i === failed);
					expect(card.includes('Try again'), name).toBe(i === failed);
					expect(card.includes(loaded), name).toBe(i !== failed);
					expect(card, name).not.toContain(empty);
				});
			}
		}
	);

	it.each([
		['a 404', fails(404)],
		['a source without it', fails(402, 'payment_required')],
		['an empty list', []]
	])('says “no data” for the statement that is not on file (%s)', async (_name, nothing) => {
		onFile();
		for (const [, path, , empty] of STATEMENTS) {
			answers[path] = nothing;
			expect((await cards()).join('')).toContain(empty);
		}
		const all = (await cards()).join('');
		for (const [, , , empty] of STATEMENTS) expect(all).toContain(empty);
		expect(all).not.toContain(FAILED);
		expect(all).not.toContain('Try again');
	});

	it('says under the figures that did load that some are missing', async () => {
		const PART = 'Some of these figures did not load.';
		const PLAN = 'More figures are part of Norviq Pro, and your plan could not be confirmed.';
		const analysis = async (plan: Plan = 'pro') =>
			(await html(plan, 'valuation')).split('id="forecast"')[0];
		answers['/v1/market/grades-consensus/ACME'] = [
			{ symbol: 'ACME', strongBuy: 1, buy: 2, hold: 3, sell: 0, strongSell: 0, consensus: 'Buy' }
		];
		answers['/v1/market/analysis/ACME'] = fails(503);
		let body = await analysis();
		expect(body).toContain('Analyst consensus');
		expect(body.split('Analyst consensus')[1]).toContain(PART);
		expect(body).toContain('Try again');

		answers['/v1/market/analysis/ACME'] = upgrade;
		body = await analysis('unknown');
		expect(body).toContain('Analyst consensus');
		expect(body).toContain(PLAN);

		// Not on file is no failure.
		delete answers['/v1/market/analysis/ACME'];
		body = await analysis();
		expect(body).toContain('Analyst consensus');
		for (const text of [PART, PLAN, FAILED, 'Try again']) expect(body).not.toContain(text);
		for (const text of [PART, PLAN]) expect(translate('pt-PT', text)).not.toBe(text);
	});

	// What the API never should send, for each request of a Pro account.
	const ODD: [string, unknown][] = [
		['{}', {}],
		['[{}]', [{}]],
		['[null]', [null]],
		['text', 'x'],
		['a number', 7],
		['a 500', fails(500)]
	];
	it.each(Object.entries(EIGHT).filter(([tab]) => tab !== '' && tab !== 'cadence'))(
		'never takes down the rest of “%s”',
		async (tab, old) => {
			const own = [...DEPTH, ...old.flatMap((part) => TWELVE[part].pro.asks)];
			for (const path of new Set(own.map((ask) => ask.split('?')[0])))
				for (const [name, body] of ODD) {
					answers = { ...ANSWERS, [path]: body };
					const seen = await html('pro', tab);
					expect(seen, `${path}: ${name}`).toContain('stock-modern-page');
					for (const part of EIGHT[tab].length > 1 ? old : [])
						expect(heading(seen, PLACE[part]), `${path}: ${name}`).toBeTruthy();
				}
		}
	);

	it('asks a statement for the currency that the profile does not give, once', async () => {
		const sheets = () => asked.filter((ask) => ask.includes('balance-sheet'));
		answers['/v1/market/analysis/ACME'] = {
			currentPrice: 10,
			dcfBearPrice: 8,
			dcfBasePrice: 12,
			dcfBullPrice: 16
		};
		answers['/v1/market/balance-sheet-statement/ACME'] = [{ reportedCurrency: 'USD' }];
		answers['/v1/stocks/ACME/insights'] = {
			projectionScenarios: [
				{ kind: 'base', years: [{ year: 2027, eps: 4, sharePriceLow: 9, sharePriceHigh: 11 }] }
			]
		};
		expect(await html('pro', 'valuation')).toContain('$9.00 - $11.00');
		expect(sheets()).toEqual([]);

		answers['/v1/market/profile/ACME'] = fails(503);
		const body = await html('pro', 'valuation');
		expect(body).toContain('Fair value range');
		expect(body).toContain('$9.00 - $11.00');
		expect(sheets()).toHaveLength(1);

		asked = [];
		await html('free', '');
		await load('free', 'valuation').catch(() => undefined);
		expect(sheets()).toEqual([]);
	});

	it('leaves the other part as it is', async () => {
		answers['/v1/market/news'] = [{ title: 'A headline', date: '', url: '' }];
		answers['/v1/market/analysis/ACME'] = { symbol: 'ACME', ttmPE: 20 };
		for (const body of [{}, fails(500)]) {
			answers['/v1/stocks/ACME/insights'] = { projectionScenarios: [{ kind: 'base', years: 1 }] };
			expect(await html('pro', 'valuation')).toContain('TTM P/E');
			answers[LATE] = body;
			const news = await html('pro', 'news');
			expect(news).toContain('A headline');
			expect(news.split('id="sentiment"')[1]).toContain(FAILED);
		}
		answers = { ...ANSWERS, '/v1/market/news': { odd: true } };
		const news = await html('pro', 'news');
		expect(news).toContain(FAILED);
		expect(news).toContain('A post');
	});

	it('keeps the posts when the reading of the day is odd', async () => {
		for (const body of [{ symbols: { ACME: {} } }, { symbols: 3 }, fails(500)]) {
			answers['/v1/insights/sentiment/symbols'] = body;
			const news = await html('pro', 'news');
			expect(news).toContain('A post');
			expect(news).not.toContain(FAILED);
		}
	});
});

/** An answer that is given later. */
function held(body: unknown) {
	let give = () => {};
	const answer = new Promise<Response>((resolve) => {
		give = () => resolve(Response.json(body));
	});
	return { answer: () => answer, give };
}

describe('a slow part', () => {
	it.each([
		['valuation', '/v1/stocks/ACME/insights', 'forecast', 'TTM P/E', 'Base scenario'],
		['news', '/v1/insights/tickers/ACME/sentiment', 'sentiment', 'A headline', 'A post']
	])('does not hold up “%s”', async (tab, path, part, first, later) => {
		answers['/v1/market/news'] = [{ title: 'A headline', date: '', url: '' }];
		answers['/v1/market/analysis/ACME'] = { symbol: 'ACME', ttmPE: 20 };
		const slow = held(ANSWERS[path]);
		answers[path] = slow.answer;

		const data = await load('pro', tab);
		// It went out with the others.
		expect(asked.some((ask) => ask.startsWith(path))).toBe(true);
		const pending = draw(data);
		expect(pending).toContain(first);
		expect(heading(pending, part)).toBeTruthy();
		expect(pending.split(`id="${part}"`)[1]).toContain('Loading…');
		expect(pending).not.toContain(later);

		slow.give();
		expect(draw({ ...data, [part]: await data[part] })).toContain(later);
	});

	it('is not asked for a free account, nor on another tab', async () => {
		for (const [plan, tab] of [
			['free', 'news'],
			['pro', 'financials'],
			['pro', '']
		] as const)
			expect(await load(plan, tab)).toMatchObject({ forecast: null, sentiment: null });
	});
});

describe('the dates', () => {
	it.each([
		['en', 'Dec 30, 2026'],
		['pt-PT', '30 dez 2026']
	] as const)('of the news and of the sentiment are written out in %s', async (locale, date) => {
		app.locale = locale;
		answers['/v1/market/news'] = [
			{ title: 'A headline', date: '2026-12-30T14:05:00Z', url: '' },
			{ title: 'Another', date: '2026-12-30 14:05:00', url: '' }
		];
		const [news, sentiment] = (await html('pro', 'news')).split('id="sentiment"');
		expect(news.split(`<time datetime="2026-12-30">${date}</time>`)).toHaveLength(3);
		expect(sentiment).toContain(translate(locale, 'Measured %@').replace('%@', date));
		expect(news + sentiment.replaceAll(/<[^>]*>/g, '')).not.toContain('T14:05');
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
