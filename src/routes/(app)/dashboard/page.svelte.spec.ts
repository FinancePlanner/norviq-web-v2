import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../layout.css';
import Harness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import type { TodayViewModel } from '#lib/features/dashboard/today/types.js';
import { paletteActions, runPaletteItem } from '#lib/components/shell/command-palette/palette.js';
import Page from './+page.svelte';
import connectPill from '#lib/components/norviq/ConnectAgentPill.svelte?raw';
import toolsPanel from '#lib/features/dashboard/panels/ToolsPanel.svelte?raw';
import assetSearch from '#lib/components/norviq/PinesSearchField.svelte?raw';
import actionQueue from '#lib/features/dashboard/command-center/ActionQueuePanel.svelte?raw';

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
	activity: {
		state: 'ok',
		groups: [
			{
				day: '2026-12-01',
				label: 'Yesterday',
				rows: [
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
						iconKind: 'portfolio',
						iconTone: 'neutral',
						href: '',
						domain: '',
						domainLabel: 'Investments'
					}
				]
			}
		]
	}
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

describe('removed-marker selectors are real', () => {
	// Each selector above must be something the removed component renders, or the
	// "absent" assertion could never fail.
	it.each([
		[connectPill, 'connect-agent-pill'],
		[toolsPanel, 'cc-tool-row'],
		[assetSearch, 'asset-search-input'],
		[actionQueue, 'cc-action-row']
	])('component source renders %#', (source, marker) => {
		expect(source).toContain(marker);
	});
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
		mount({ activity: { state: 'empty', groups: [] } });
		await expect.element(page.getByText('No activity yet')).toBeVisible();
	});

	it('shows an error with a retry, not the empty state, when activity failed to load', async () => {
		mount({ activity: { state: 'error', groups: [] } });
		const section = page.getByRole('alert').filter({ hasText: 'Recent activity is unavailable' });
		await expect.element(section).toBeVisible();
		await expect.element(section.getByRole('button', { name: 'Try again' })).toBeVisible();
		expect(document.body.textContent).not.toContain('No activity yet');
	});

	it('drops the old tools, inbox, search and duplicate links', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Good morning' })).toBeVisible();
		const text = document.body.textContent ?? '';
		for (const gone of ['Full activity', 'Open period', 'Needs you now']) {
			expect(text).not.toContain(gone);
		}
		for (const marker of [
			'.connect-agent-pill',
			'.cc-tool-row',
			'#asset-search-input',
			'.cc-action-row'
		]) {
			expect(document.querySelector(marker), marker).toBeNull();
		}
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

describe('Recent activity', () => {
	it('shows the day header, the amount and the domain label', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible();
		const row = document.querySelector('.today-activity-row') as HTMLElement;
		expect(row.textContent).toContain('Bought AAPL');
		expect(row.textContent).toContain('€120.00');
		expect(row.textContent).toContain('Investments');
		expect(row.textContent).not.toContain('AAPL AAPL');
	});
});

describe('the Record spend palette action', () => {
	const record = paletteActions((s) => s).find((a) => a.label === 'Record spend')!;

	it('opens the quick-expense modal on Today instead of navigating', async () => {
		mount();
		await expect.element(page.getByRole('heading', { name: 'Good morning' })).toBeVisible();
		const go = vi.fn<(href: string) => void>();
		runPaletteItem(record, go);
		await expect.element(page.getByRole('dialog')).toBeVisible();
		expect(go).not.toHaveBeenCalled();
	});

	it('still navigates where no page handles it', () => {
		const go = vi.fn<(href: string) => void>();
		runPaletteItem(record, go);
		expect(go).toHaveBeenCalledWith('/expenses/record');
	});
});
