import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../layout.css';
import Harness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import type { TodayViewModel } from '#lib/features/dashboard/today/types.js';
import Page from './+page.svelte';

const vm: TodayViewModel = {
	greeting: 'Good morning',
	summary: 'Spending is on track.',
	range: '1M',
	hero: {
		label: 'Portfolio value',
		state: 'ok',
		total: { value: 12000, currency: 'EUR' },
		subtotals: [],
		delta: null,
		points: [],
		asOf: '2026-12-01',
		stale: false,
		chartSummary: null
	},
	focusInput: {
		budget: { spent: 2100, planned: 2000 },
		goals: [],
		alerts: [],
		earnings: [],
		heldSymbols: [],
		setup: { cardVisible: false, done: ['add_holding', 'set_budget', 'set_goal'] }
	},
	spending: {
		state: 'ok',
		currency: 'EUR',
		spent: 2100,
		planned: 2000,
		remaining: -100,
		daysLeft: 5,
		dailyAllowance: null,
		month: '2026-12'
	},
	goals: { state: 'empty', active: 0, behind: 0, rows: [] },
	activity: [
		{
			title: 'Bought AAPL',
			subtitle: '',
			relativeTime: '1h ago',
			timestamp: 'Dec 1, 9:00 AM',
			amount: '€120.00',
			hasAmount: true,
			amountPositive: false,
			tone: 'neutral',
			badgeLabel: 'AAPL',
			iconKind: 'buy',
			iconTone: 'neutral',
			href: '',
			domain: ''
		}
	]
};

function mount(over: Partial<TodayViewModel> = {}) {
	const data = { vm: { ...vm, ...over }, guidedStart: { visible: false } };
	return render(Harness, { props: { Page, props: { data, form: null, params: {} } } });
}

beforeEach(() => {
	localStorage.clear();
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response(JSON.stringify({ vm: null }), { status: 200 }))
		)
	);
});

describe('Today page', () => {
	it('lists the sections in DOM order', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Good morning' })).toBeVisible();
		await expect.element(page.getByRole('heading', { name: /Your focus today/ })).toBeVisible();
		const order = [
			'h1',
			'.today-hero',
			'#focus-heading',
			'.spending-figures',
			'.goals-empty',
			'[data-market-brief-shell]',
			'.today-activity'
		].map((sel) => {
			const el = document.querySelector(sel);
			expect(el, sel).not.toBeNull();
			return el as Element;
		});
		for (let i = 1; i < order.length; i++) {
			expect(
				order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
				`${i}`
			).toBeTruthy();
		}
		expect(document.querySelectorAll('h1')).toHaveLength(1);
		expect(document.body.textContent).toContain('Recent activity');
		expect(document.body.textContent).toContain('Bought AAPL');
	});

	it('has exactly one link to the full activity page', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Good morning' })).toBeVisible();
		const links = document.querySelectorAll('a[href="/dashboard/activity"]');
		expect(links).toHaveLength(1);
		expect(links[0].textContent?.trim()).toBe('All activity →');
	});

	it('shows an empty state when there is no activity', async () => {
		mount({ activity: [] });
		await expect.element(page.getByText('No activity yet')).toBeVisible();
	});

	it('drops the old tools, inbox, search and duplicate links', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Good morning' })).toBeVisible();
		const text = document.body.textContent ?? '';
		for (const gone of ['Full activity', 'Open period', 'Needs you now']) {
			expect(text).not.toContain(gone);
		}
		expect(document.querySelector('.connect-agent-pill')).toBeNull();
		expect(document.querySelector('.tools-panel, [data-tools-panel]')).toBeNull();
		expect(document.querySelector('.asset-search, [data-asset-search]')).toBeNull();
		expect(document.querySelector('.cc-rail-now')).toBeNull();
	});

	it('uses the Today root, not the legacy overview one', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Good morning' })).toBeVisible();
		const root = document.querySelector('.today-page');
		expect(root).not.toBeNull();
		expect(root?.classList.contains('overview-modern-page')).toBe(false);
		expect(root?.classList.contains('app-page-content')).toBe(true);
	});
});
