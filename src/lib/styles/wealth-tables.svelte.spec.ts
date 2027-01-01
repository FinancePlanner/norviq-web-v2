import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import '../../routes/layout.css';
import Forecast from '../../routes/(app)/forecast/+page.svelte';
import Rebalancing from '../../routes/(app)/portfolio/rebalancing/+page.svelte';
import Rules from '../../routes/(app)/portfolio/rebalancing-rules/+page.svelte';
import Screens from '../../routes/(app)/portfolio/screens/+page.svelte';
import OnePage from '../../routes/(app)/portfolio/one-page/+page.svelte';
import Earnings from '../../routes/(app)/portfolio/earnings/+page.svelte';
import SectorGains from '../../routes/(app)/portfolio/sector-gains/+page.svelte';
import Pilot from '../../routes/(app)/pilots/[slug]/+page.svelte';
import Follow from '../../routes/(app)/pilot-follows/[id]/+page.svelte';
import Tax from '../../routes/(app)/tax/+page.svelte';
import ChartResult from '#lib/features/stock/builder/ChartBuilderResult.svelte';
import { emptyVisualizer } from '#lib/features/portfolio/earningsviz/types.js';
import WatchlistImport from '#lib/features/portfolio/watchlist/WatchlistCSVImportPanel.svelte';
import WatchlistRows from '#lib/features/portfolio/watchlist/WatchlistRowsPanel.svelte';
import TaxScenario from '#lib/features/money/tax/components/ScenarioPanel.svelte';
import ScreenshotPreview from '#lib/features/portfolio/workspace/ScreenshotImportPreviewPanel.svelte';
import { inkLines } from './ink-lines';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	cleanup();
	await page.viewport(innerWidth, innerHeight);
});

const data = (vm: object, rest: object = {}) => ({
	data: { vm, title: '', isPro: true, ...rest },
	form: null,
	params: {}
});
const long = 'A long name without any meaning';
const portfolio = { id: 'p1', name: 'Main Portfolio' };
const drift = {
	id: 'b1',
	label: long,
	severity: '',
	currentBasisPoints: 9000,
	targetBasisPoints: 6000,
	driftBasisPoints: 3000,
	driftValue: -234567.89,
	children: []
};
const pilot = {
	slug: 'p',
	name: 'Pilot',
	kindLabel: 'Investor',
	updatedLabel: '',
	hasTrades: true,
	href: '/pilots/p'
};
const filed = {
	symbol: 'AAPL',
	symbolHref: '',
	side: 'Buy',
	instrument: 'Stock',
	amount: '$100,001 to $250,000',
	traded: '1 Dec 2026',
	disclosed: '20 Dec 2026'
};

const TABLES: [string, unknown, object, string[]][] = [
	[
		'forecast',
		Forecast,
		data({
			error: '',
			portfolios: [],
			editing: null,
			defaults: null,
			forecasts: [],
			run: {
				assumptions: { baseCurrency: 'EUR' },
				startingValue: 20000,
				timeline: [
					{
						month: 12,
						monthlyIncome: 3100,
						monthlySpending: 1500,
						bands: [10, 50, 90].map((percentile) => ({ percentile, value: percentile * 100000 }))
					}
				]
			}
		}),
		['Latest projection']
	],
	[
		'rebalancing',
		Rebalancing,
		data({
			portfolios: [portfolio],
			selected: portfolio,
			overview: {
				totalValue: 1000000,
				baseCurrency: 'USD',
				severity: '',
				totalDriftBasisPoints: 0,
				priceQuality: 'live',
				rows: [drift],
				warnings: [],
				openAlertCount: 0,
				model: {
					id: 'm1',
					revision: 1,
					name: 'Core',
					groupingMode: 'custom',
					minimumTradeAmount: 10,
					defaultTargetThresholdBasisPoints: 500,
					totalThresholdBasisPoints: 300,
					fractionalSharesEnabled: true,
					flatFee: 0,
					buckets: []
				}
			},
			models: [],
			simulation: null,
			plans: [],
			history: {
				completedCount: 0,
				averageDriftBeforeBasisPoints: 0,
				averageDriftAfterBasisPoints: 0,
				averageDaysBetweenRebalances: null
			},
			alerts: [],
			preferences: { pushEnabled: false },
			cashFlow: 0,
			notice: '',
			error: ''
		}),
		['Table: Allocation drift']
	],
	[
		'rebalancing rules',
		Rules,
		data({
			selectedID: 'p1',
			portfolios: [portfolio],
			policy: null,
			preview: {
				portfolioValue: 17865.43,
				currency: 'EUR',
				maximumDrift: 0.1,
				warnings: [],
				trades: [
					{
						symbol: 'VTI',
						action: 'buy',
						currentWeight: 0.5,
						targetWeight: 0.6,
						amount: 1234567.89
					}
				]
			},
			events: [],
			error: ''
		}),
		['Review draft']
	],
	[
		'sector gains',
		SectorGains,
		data({
			hasData: true,
			chart: null,
			subtitle: '',
			totalUnrealizedPnl: '',
			totalMarketValue: '',
			rows: [
				{
					sector: 'Communication Services',
					positive: true,
					unrealizedPnl: '+$1,234,567.89',
					unrealizedPnlPercent: '+123.45%',
					weightPercent: '100.0%'
				}
			]
		}),
		['Sector breakdown']
	],
	[
		'pilot',
		Pilot,
		data({
			pilot,
			following: null,
			lagNote: '',
			skippedPutsNote: '',
			weights: [{ symbol: 'A_VERY_LONG_SYMBOL.LISBON.OR.PARIS', symbolHref: '', weight: '100.0%' }],
			disclosures: [filed]
		}),
		['Table: Current book', 'Table: Recent disclosures']
	],
	[
		'followed pilot',
		Follow,
		data({
			pilot,
			targetLabel: 'Portfolio',
			statusLabel: 'Active',
			isPortfolio: false,
			chartLabels: [],
			chartValues: [],
			eventsError: false,
			events: [
				{
					date: '1 Dec 2026',
					label: 'Bought',
					tone: 'gain',
					symbol: 'AAPL',
					symbolHref: '',
					quantity: '1,234.5678',
					price: '$1,234.56',
					note: long
				}
			]
		}),
		['Table: Copied trades']
	],
	[
		'tax',
		Tax,
		data({
			jurisdiction: 'US',
			taxYear: 2026,
			isPro: true,
			errorMessage: '',
			accountFilter: '',
			assetFilter: '',
			statusFilter: '',
			assetClasses: [],
			context: {
				defaultReportingCurrency: 'USD',
				profile: null,
				accounts: [],
				instruments: [],
				fundLots: []
			},
			carryforwards: null,
			notifications: { enabled: false, minimumBenefit: 0, cooldownDays: 7 },
			reports: [],
			actionPlans: [{ id: 'a1', createdAt: '2026-12-01T10:00:00Z', status: 'completed', legs: [] }],
			dashboard: {
				summary: {},
				taxDrag: null,
				assumptions: [],
				disclaimer: '',
				locationOpportunities: [],
				opportunities: [
					{
						id: 'o1',
						symbol: 'AAPL',
						status: 'actionable',
						instrumentType: 'stock',
						holdingPeriod: 'long_term',
						unrealizedLoss: { amount: 1234567.89, currency: 'USD' },
						estimatedTaxBenefit: { amount: 1234567.89, currency: 'USD' },
						replacementCandidates: []
					}
				]
			}
		}),
		['Opportunities', 'Plan history']
	],
	[
		'watchlist',
		WatchlistRows,
		{
			vm: { sentiment: { show: false } },
			rows: [
				{
					id: 'w1',
					symbol: 'AAPL',
					detailURL: '/portfolio/AAPL',
					rawGain: 0,
					rawWeight: 0,
					sentiment: {}
				}
			],
			sort: 'name',
			quotes: new Map(),
			onedit: () => {},
			onremove: () => {}
		},
		['Watchlist']
	],
	[
		'watchlist import',
		WatchlistImport,
		{
			vm: {
				listID: 'l1',
				listName: '',
				error: '',
				errors: [],
				committed: false,
				rows: [{ line: 1, symbol: 'A_VERY_LONG_SYMBOL', note: 'note '.repeat(3), action: 'insert' }]
			}
		},
		['Import watchlist CSV']
	],
	[
		'screenshot import',
		ScreenshotPreview,
		{
			vm: {
				error: '',
				errors: [],
				committed: false,
				imageCount: 1,
				kind: 'holdings',
				rows: [
					{ symbol: 'AAPL', shares: '1', buyPrice: '', buyDate: '', existing: '', confidence: 1 }
				]
			}
		},
		['Positions']
	],
	[
		'tax scenario',
		TaxScenario,
		{
			s: {
				id: 's1',
				baseline: { currentYearTax: 0 },
				harvestNow: { currentYearTax: 0 },
				estimatedNetBenefit: 0,
				warnings: [],
				allocationImpacts: [
					{
						maximumWeightChange: 0.1,
						changes: [{ symbol: long.replaceAll(' ', ''), beforeWeight: 0.5, afterWeight: 0.4 }]
					}
				]
			},
			submit: () => {}
		},
		['Allocation before and after']
	],
	[
		'chart builder',
		ChartResult,
		{
			result: {
				error: '',
				hasData: true,
				title: 'Revenue',
				period: 'annual',
				seriesCount: 1,
				csvURL: '/x.csv',
				mixedUnits: false,
				chartType: 'line',
				chartID: 'c1',
				labels: ['2024', '2025'],
				series: [{ name: 'AAPL', values: [1, 2] }],
				showGrowth: true,
				growth: {
					periods: ['2024', '2025', '2026'],
					rows: [
						{
							label: long,
							yoy: ['+10.0%', '+10.0%', '+10.0%'],
							totalChange: '+33.1%',
							cagr: '+10.0%'
						}
					]
				}
			}
		},
		['Growth']
	]
];

/** The boxes of the page whose content is wider than they are. */
const wide = () =>
	[...document.querySelectorAll<HTMLElement>('body *')].filter(
		(el) => /auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth
	);
const named = () =>
	[...document.querySelectorAll('[role=region][tabindex="0"]')].map((el) =>
		el.getAttribute('aria-label')
	);

describe('a table wider than its box', () => {
	it.each(TABLES)('can be reached by keyboard: %s', async (_, component, props, names) => {
		await page.viewport(280, 900);
		render(component as never, props as never);
		await expect.poll(named).toEqual(names);
		for (const box of wide()) expect(box.tabIndex, box.className).toBe(0);
		await page.viewport(2400, 900);
		// Nothing to scroll: no stop for the Tab key, and no name.
		await expect.poll(named).toEqual([]);
	});
});

const evaluation = {
	symbolCount: 3,
	evaluatedAt: '2026-12-01T10:00:00Z',
	matches: [{ symbol: 'AAPL' }, { symbol: 'MSFT' }]
};
const OTHERS: [string, unknown, object][] = [
	[
		'one page',
		OnePage,
		data({
			portfolioID: 'p1',
			totalValue: '$0.00',
			heroSubtitle: '',
			trendLabel: '',
			hasLoadError: false,
			other: '10.0%',
			rows: [{ symbol: 'AAPL', weight: '90.0%', marketValue: '', totalGLPct: '', chgPct: '' }],
			share: {
				scope: 'p1',
				url: 'http://localhost/p/x',
				error: '',
				others: [{ scope: 'p2', label: 'Other', url: 'http://localhost/p/y' }]
			}
		})
	],
	[
		'earnings',
		Earnings,
		data({ monthLabel: '', visualizer: emptyVisualizer(), calendarDays: [], upcoming: [] })
	],
	[
		'screens',
		Screens,
		data({
			error: '',
			lists: [],
			screens: [],
			catalog: [],
			editing: null,
			evaluation,
			history: [evaluation],
			historyScreenID: 's1'
		})
	]
];

describe('a line', () => {
	it.each([
		...TABLES.map(([name, component, props]) => [name, component, props] as const),
		...OTHERS
	])('is not drawn in the colour of the text: %s', async (_, component, props) => {
		await page.viewport(1440, 900);
		render(component as never, props as never);
		expect(document.body.textContent?.trim()).not.toBe('');
		expect(inkLines()).toEqual([]);
	});
});

it('tells the matches of a screen that open a stock from those that do not', async () => {
	const [, screens, props] = OTHERS.find(([name]) => name === 'screens')!;
	await page.viewport(1440, 900);
	const { container } = render(screens as never, props as never);
	const link = container.querySelector<HTMLElement>('a[href="/portfolio/MSFT"]')!;
	const plain = [...container.querySelectorAll('span')].find((e) => e.textContent === 'MSFT')!;
	container.insertAdjacentHTML('beforeend', '<i style="color: var(--color-tint)"></i>');
	const tint = getComputedStyle(container.querySelector('i')!).color;
	expect(getComputedStyle(link).color).toBe(tint);
	expect(getComputedStyle(plain).color).not.toBe(tint);

	const line = () => getComputedStyle(link).textDecorationLine;
	expect(line()).toBe('none');
	await userEvent.hover(link);
	expect(line()).toBe('underline');
	await userEvent.unhover(link);
	expect(line()).toBe('none');
	// As with the keyboard: the link before it has the focus.
	container.querySelector<HTMLElement>('a[href="/portfolio/AAPL"]')!.focus();
	await userEvent.keyboard('{Tab}');
	expect(document.activeElement).toBe(link);
	expect(line()).toBe('underline');
});
