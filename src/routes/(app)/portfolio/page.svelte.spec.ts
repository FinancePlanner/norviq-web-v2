import { focusManager } from '@tanstack/svelte-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../layout.css';
import Harness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ url: '' }));
vi.mock('$app/state', () => ({
	page: {
		data: { locale: 'en' },
		get url() {
			return new URL(app.url);
		}
	}
}));
const nav = vi.hoisted(() => ({
	goto: vi.fn<() => Promise<void>>(),
	invalidateAll: vi.fn<() => Promise<void>>()
}));
vi.mock('$app/navigation', () => nav);

const position = {
	id: 'id-aaa',
	symbol: 'AAA',
	sentiment: { hasReading: false, label: 'No chatter' },
	subtitle: 'Holding',
	sharesRaw: '4',
	costBasis: '$40.00',
	hasPrice: true,
	marketValue: '$48.00',
	lastPrice: '$12.00',
	chgPct: '+1.00%',
	todayGL: '+$2.00',
	totalGL: '+$8.00',
	totalGLPct: '+20.00%',
	weightPct: '100.0%',
	rawGain: 8,
	rawWeight: 100,
	notes: '',
	category: 'stock',
	targetAlertPrice: '',
	targetAlertID: '',
	detailURL: '/portfolio/aaa'
};
const figures = {
	heroLabel: 'Portfolio value',
	totalValue: '$48.00',
	hero: null,
	holdingsValue: '$48.00',
	cashBalance: '$0.00',
	costBasis: '$40.00',
	unrealized: { amount: '+$8.00', percent: '+20.00%', direction: 'up' },
	today: { amount: '+$2.00', percent: '+4.35%', direction: 'up' },
	chartLabels: [],
	chartValues: []
};
const vm = () => ({
	...figures,
	loadedAt: 1000,
	positions: [position],
	assetFilters: [{ id: 'all', label: 'All' }],
	portfolios: [],
	selectedPortfolio: 'p1',
	selectedTimeRange: '1M',
	isPro: true,
	showAddPosition: false,
	addPosition: {
		portfolioID: '',
		symbol: '',
		category: 'stock',
		shares: '',
		buyPrice: '',
		buyDate: '',
		notes: '',
		range: '1M',
		error: '',
		currentPortfolioValue: 0
	},
	sentiment: { show: false, badge: { hasReading: false, label: '' } },
	hasLoadError: false,
	followingPilot: null
});

const good = {
	at: 2000,
	updatedAt: '15:58:00',
	rows: [
		{
			...position,
			lastPrice: '$9.00',
			marketValue: '$36.00',
			todayGL: '−$10.00',
			chgPct: '−21.74%'
		}
	],
	figures: {
		...figures,
		totalValue: '$36.00',
		holdingsValue: '$36.00',
		unrealized: { amount: '−$4.00', percent: '−10.00%', direction: 'down' },
		today: { amount: '−$10.00', percent: '−21.74%', direction: 'down' }
	}
};

type Reply = () => Response;
const server = {
	poll: (() => new Response(null, { status: 503 })) as Reply,
	del: null as Reply | null
};
const calls: { url: string; method: string }[] = [];
beforeEach(() => {
	calls.length = 0;
	app.url = 'http://x/portfolio?portfolio=p1';
	server.poll = () => new Response(null, { status: 503 });
	server.del = null;
	nav.goto.mockReset();
	nav.invalidateAll.mockReset();
	// Every request is answered here: nothing may reach a server.
	vi.stubGlobal(
		'fetch',
		vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url, init) => {
			const method = init?.method ?? 'GET';
			calls.push({ url, method });
			if (method === 'DELETE') {
				if (!server.del) throw new TypeError('offline');
				return server.del();
			}
			return server.poll();
		})
	);
});
afterEach(() => {
	focusManager.setFocused(undefined);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const mount = () => render(Harness, { props: { Page, props: { data: { vm: vm() } } } });
const text = (selector: string) =>
	document.querySelector(selector)!.textContent!.replace(/\s+/g, ' ');
const polls = () => calls.filter((c) => c.url.startsWith('/portfolio/quotes'));
const pollAgain = async () => {
	const before = polls().length;
	focusManager.setFocused(false);
	focusManager.setFocused(true);
	await vi.waitFor(() => expect(polls().length).toBeGreaterThan(before));
};

describe('the Holdings poll', () => {
	beforeEach(() => page.viewport(1280, 900));

	it('asks for the portfolio and range on screen', async () => {
		await mount();
		await vi.waitFor(() => expect(polls().length).toBeGreaterThan(0));
		expect(polls()[0].url).toBe('/portfolio/quotes?portfolio=p1&range=1M');
	});

	// The page load got no portfolio either, whatever the picker shows.
	it('asks for no portfolio when the address names none', async () => {
		app.url = 'http://x/portfolio';
		await mount();
		await vi.waitFor(() => expect(polls().length).toBeGreaterThan(0));
		expect(polls()[0].url).toBe('/portfolio/quotes?portfolio=&range=1M');
	});

	it('moves the value, the strip and the rows together', async () => {
		server.poll = () => Response.json(good);
		await mount();
		await vi.waitFor(() => expect(text('.holdings-value')).toContain('$36.00'));
		expect(text('.holdings-strip')).toContain('−$10.00');
		expect(text('.holdings-strip')).toContain('−$4.00');
		expect(text('.holdings-row')).toContain('$36.00');
		expect(text('.holdings-row')).toContain('−$10.00');
	});

	it('keeps the whole of the last good answer when a poll fails', async () => {
		await mount();
		await vi.waitFor(() => expect(polls().length).toBeGreaterThan(0));
		expect(text('.holdings-value')).toContain('$48.00');
		expect(text('.holdings-row')).toContain('$48.00');

		server.poll = () => Response.json(good);
		await pollAgain();
		await vi.waitFor(() => expect(text('.holdings-value')).toContain('$36.00'));
		server.poll = () => new Response(null, { status: 503 });
		await pollAgain();
		await new Promise<void>((done) => {
			setTimeout(done, 100);
		});
		expect(text('.holdings-value')).toContain('$36.00');
		expect(text('.holdings-strip')).toContain('−$10.00');
		expect(text('.holdings-row')).toContain('$36.00');
	});

	it('ignores an answer older than the page load', async () => {
		server.poll = () => Response.json({ ...good, at: 500 });
		await mount();
		await vi.waitFor(() => expect(polls().length).toBeGreaterThan(0));
		await new Promise<void>((done) => {
			setTimeout(done, 100);
		});
		expect(text('.holdings-value')).toContain('$48.00');
	});

	it('reloads the page instead when the holdings themselves have changed', async () => {
		server.poll = () => Response.json({ ...good, rows: [] });
		await mount();
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalled());
		expect(text('.holdings-value')).toContain('$48.00');
	});
});

describe('delete from the row menu', () => {
	const remove = async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(true);
		await userEvent.click(page.getByRole('button', { name: 'Actions for AAA' }));
		await userEvent.click(page.getByRole('button', { name: 'Delete position' }));
		await vi.waitFor(() =>
			expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([
				'/portfolio/positions/id-aaa'
			])
		);
	};
	const actionDialog = () =>
		document.querySelector<HTMLDialogElement>('#position-action-dialog dialog')!;

	it('shows the reason when the server refuses', async () => {
		server.del = () =>
			Response.json({
				panel: 'edit',
				form: {
					id: 'id-aaa',
					symbol: 'AAA',
					category: 'stock',
					shares: '4',
					buyPrice: '10',
					buyDate: '2026-01-02',
					notes: '',
					range: '1M',
					error: 'This holding follows a pilot.'
				}
			});
		await mount();
		await remove();
		await vi.waitFor(() => expect(actionDialog().open).toBe(true));
		await expect.element(page.getByText('This holding follows a pilot.')).toBeVisible();
		expect(document.body.textContent).not.toContain("Couldn't delete the position.");
	});

	it.each([
		['a server error', () => new Response(null, { status: 502 })],
		['no connection', null]
	])('says so on %s', async (_, reply) => {
		server.del = reply;
		await mount();
		await remove();
		await vi.waitFor(() => expect(actionDialog().open).toBe(true));
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent("Couldn't delete the position. Try again.");
	});

	it('follows the redirect of a delete that worked', async () => {
		server.del = () => Response.json({ redirect: '/portfolio' });
		await mount();
		await remove();
		await vi.waitFor(() => expect(nav.goto).toHaveBeenCalled());
		expect(document.querySelector('[role="alert"]')).toBeNull();
	});
});
