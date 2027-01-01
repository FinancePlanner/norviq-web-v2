import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../routes/layout.css';
import Portfolios from '../../routes/(app)/portfolios/+page.svelte';
import Activity from '../../routes/(app)/dashboard/activity/+page.svelte';
import Dividends from '../../routes/(app)/portfolio/dividends/+page.svelte';
import Watchlist from '../../routes/(app)/portfolio/watchlist/+page.svelte';
import Retirement from '../../routes/(app)/portfolio/retirement/+page.svelte';
import Rebalancing from '../../routes/(app)/portfolio/rebalancing/+page.svelte';
import Pulse from '../../routes/(app)/dashboard/pulse/+page.svelte';
import Harness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	await page.viewport(innerWidth, innerHeight);
});

const below = (upper: string, lower: string) =>
	Math.round(
		document.querySelector(lower)!.getBoundingClientRect().top -
			document.querySelector(upper)!.getBoundingClientRect().bottom
	);

describe('two columns on a phone', () => {
	it('keep the portfolio list and the new portfolio form apart', async () => {
		await page.viewport(390, 844);
		render(Portfolios, {
			props: {
				data: {
					portfolios: [],
					selected: null,
					cash: [],
					members: [],
					invitations: [],
					pilotFollows: [],
					pilotsEnabled: false,
					isPro: false,
					notice: '',
					error: ''
				},
				form: null,
				params: {}
			} as never
		});
		await expect.element(page.getByText('New portfolio')).toBeVisible();
		expect(below('.vigil-command-split-main', '.vigil-command-split-aside')).toBe(16);
	});

	it('put one card gap between the cards beside the timeline', async () => {
		await page.viewport(1440, 900);
		render(Activity, {
			props: {
				data: {
					vm: {
						activitiesError: true,
						activities: [],
						financialHealth: {
							score: 40,
							scoreText: '40',
							tone: 'fair',
							summaryText: 'Needs Attention'
						},
						recentSpend: []
					}
				},
				form: null,
				params: {}
			} as never
		});
		await expect.element(page.getByText('Recent spend')).toBeVisible();
		expect(below('.financial-health-panel', '.recent-spend-panel')).toBe(16);
	});
});

const portfolio = { id: 'p1', name: 'Main Portfolio' };
const splits = [
	{
		name: 'dividends',
		Page: Dividends,
		data: {
			isPro: true,
			vm: {
				available: true,
				currency: 'USD',
				monthlyChart: null,
				annualProjectedIncome: '',
				upcoming: []
			}
		}
	},
	{
		name: 'watchlist',
		Page: Watchlist,
		data: { vm: { rows: [], lists: [], selectedListID: '', error: '', notice: '' } }
	},
	{
		name: 'retirement',
		Page: Retirement,
		data: {
			picker: false,
			portfolios: [portfolio],
			portfolio,
			projection: null,
			notice: '',
			error: '',
			plan: {
				input: {
					currentAge: 40,
					retirementAge: 67,
					longevityAge: 95,
					jurisdiction: 'PT',
					annualSalary: 30000,
					desiredAnnualSpending: 20000,
					accounts: [],
					expectedAnnualReturn: 0.05,
					annualVolatility: 0.1,
					inflationRate: 0.02
				}
			}
		}
	},
	{
		name: 'rebalancing',
		Page: Rebalancing,
		data: {
			vm: {
				portfolios: [portfolio],
				selected: portfolio,
				overview: {
					totalValue: 0,
					baseCurrency: 'USD',
					severity: '',
					totalDriftBasisPoints: 0,
					priceQuality: 'live',
					rows: [],
					warnings: [],
					openAlertCount: 0,
					model: null
				},
				simulation: null,
				plans: [],
				alerts: [],
				history: {
					completedCount: 0,
					averageDriftBeforeBasisPoints: 0,
					averageDriftAfterBasisPoints: 0
				},
				preferences: { pushEnabled: false },
				cashFlow: 0
			}
		}
	}
];

describe.each(splits)('the two columns of $name', ({ Page, data }) => {
	it.each([390, 1440])('stand one card padding apart at %ipx', async (width) => {
		await page.viewport(width, 900);
		render(Harness, { props: { Page, props: { data, form: null, params: {} } } });
		await expect.poll(() => document.querySelector('.vigil-command-split-aside')).toBeTruthy();
		const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
		const main = box('.vigil-command-split-main');
		const aside = box('.vigil-command-split-aside');
		// The watchlist puts its lists first, so either column may lead.
		const between =
			width < 1024
				? Math.max(aside.top - main.bottom, main.top - aside.bottom)
				: Math.max(aside.left - main.right, main.left - aside.right);
		expect(Math.round(between)).toBe(16);
	});
});

describe('the Period page', () => {
	const moved = { moverChips: [], indexChips: [], aiSummary: 'Flat week.', isPro: true };
	it.each([
		['while it loads', new Promise<never>(() => {})],
		['once it has loaded', Promise.resolve(moved)]
	])('keeps its blocks one section gap apart %s', async (_, whyMoved) => {
		await page.viewport(1440, 900);
		const overview = {
			loadErrors: {},
			activities: [],
			focusPoints: [],
			goalsError: false,
			currency: 'EUR',
			spendCurrency: 'EUR',
			financialHealth: { score: 40, scoreText: '40', tone: 'fair', summaryText: 'Fair' },
			insightCards: [],
			recentSpend: []
		};
		const vm = {
			rangeLabel: '30 days',
			rangeOptions: [],
			pillarSlices: null,
			heatmap: null,
			overview: { ...overview, spendingChart: null }
		};
		const pending = new Promise<never>(() => {});
		const data = { vm, whyMoved, economyPulse: pending };
		render(Harness, { props: { Page: Pulse, props: { data } } });
		await expect.element(page.getByText('Monthly spend')).toBeVisible();
		await expect.poll(() => document.querySelector('.why-moved-strip')).toBeTruthy();
		expect(below('.cc-pulse-grid', '.why-moved-strip')).toBe(24);
		expect(below('.why-moved-strip', '.overview-dashboard-grid')).toBe(24);
	});
});
