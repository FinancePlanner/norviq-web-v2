import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import type { ForecastTabVM } from '../detail.js';
import NewsTab from './NewsTab.svelte';
import CompareTab from './CompareTab.svelte';
import ForecastTab from './ForecastTab.svelte';
import StatementTable from './StatementTable.svelte';
import EarningsTab from './EarningsTab.svelte';
import StatementsTab from './StatementsTab.svelte';
import ValuationTab from './ValuationTab.svelte';
import AnalysisTab from '../analysis/AnalysisTab.svelte';
import { emptyAnalysisTab, emptyDCFBand } from '../analysis/types.js';

const nav = vi.hoisted(() => ({ invalidateAll: vi.fn<() => Promise<void>>() }));
vi.mock('$app/navigation', () => ({ invalidateAll: nav.invalidateAll }));
vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

/** A promise settled by hand. */
function held<T>() {
	let settle!: (value: T) => void;
	const promise = new Promise<T>((resolve) => {
		settle = resolve;
	});
	return { promise, settle };
}

beforeEach(() => {
	nav.invalidateAll.mockReset().mockResolvedValue();
});

describe('the headlines', () => {
	const articles = (count: number, url = true) =>
		Array.from({ length: count }, (_, i) => ({
			headline: `Headline ${i + 1}`,
			source: 'Market',
			symbol: 'NVDA',
			date: 'Dec 30, 2026',
			dateISO: '2026-12-30',
			url: url ? `https://news.test/${i}` : ''
		}));
	const news = (count: number, symbol = 'NVDA', url = true) => ({
		vm: { hasData: true, trouble: '' as const, articles: articles(count, url) },
		symbol,
		sentiment: null
	});
	const shown = () => document.querySelectorAll('.news-card').length;
	const more = page.getByRole('button', { name: 'Show more' });

	it.each([true, false])('are eight, and all after “Show more” (links: %s)', async (url) => {
		const view = await render(NewsTab, news(25, 'NVDA', url));
		expect(shown()).toBe(8);
		await userEvent.click(more);
		expect(shown()).toBe(25);
		await expect.element(more).not.toBeInTheDocument();
		// On with the first one it brought.
		expect(document.activeElement?.textContent).toContain('Headline 9');
		// Those of another stock are eight again.
		await view.rerender(news(25, 'AMD', url));
		expect(shown()).toBe(8);
	});

	it('need no button when there are eight', async () => {
		await render(NewsTab, news(8));
		expect(shown()).toBe(8);
		await expect.element(more).not.toBeInTheDocument();
	});

	it('leave the lock its room, with the button inside', async () => {
		const { innerWidth, innerHeight } = window;
		for (const width of [390, 1440]) {
			await page.viewport(width, 900);
			const view = await render(NewsTab, news(3));
			const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
			const last = [...document.querySelectorAll('.news-card')].at(-1)!.getBoundingClientRect();
			const lock = box('.pro-gate-overlay');
			const section = box('section[aria-labelledby="sentiment"]');
			expect(box('#sentiment').top).toBeGreaterThanOrEqual(last.bottom);
			expect(lock.top).toBeGreaterThanOrEqual(box('#sentiment').bottom);
			expect(lock.bottom).toBeLessThanOrEqual(section.bottom + 1);
			for (const button of document.querySelectorAll(
				'.pro-gate-overlay a, .pro-gate-overlay button'
			))
				expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(lock.bottom);
			await view.unmount();
		}
		await page.viewport(innerWidth, innerHeight);
	});
});

const note = () => getComputedStyle(document.querySelector('[data-trouble]')!.parentElement!);

it('an earnings history that did not load says so without a card in its card', async () => {
	const earnings = { hasData: false, trouble: 'failed', streakHeadline: '', events: [] };
	await render(EarningsTab, { vm: { symbol: 'NVDA', earnings } as never });
	await expect.element(page.getByText('Earnings history')).toBeVisible();
	expect(note().padding).toBe('0px');
	expect(note().borderWidth).toBe('0px');
	expect(note().boxShadow).toBe('none');
});

it('a statement that did not load says so without a card in its card', async () => {
	const vm = {
		hasData: true,
		trouble: '' as const,
		troubles: { balanceSheet: '' as const, cashFlow: 'failed' as const, ratios: '' as const },
		balanceSheet: [{ label: 'Total assets', value: '5' }],
		cashFlow: [],
		ratioRows: [{ label: 'Current ratio', value: '5' }],
		balancePeriod: '',
		cashFlowPeriod: '',
		ratiosPeriod: ''
	};
	const view = await render(StatementsTab, { vm });
	expect(note().padding).toBe('0px');
	expect(note().borderWidth).toBe('0px');
	expect(note().boxShadow).toBe('none');
	// On its own it is the card.
	await view.rerender({ vm: { ...vm, trouble: 'failed' } });
	expect(note().padding).not.toBe('0px');
});

describe('figures stand still', () => {
	const figure = '1,234.00';
	const event = {
		date: 'Dec 30, 2026',
		dateISO: '2026-12-30',
		epsActual: figure,
		epsEstimated: '1.00',
		revenueActual: figure,
		revenueEstimated: '1.00',
		surprise: '',
		verdict: 'Beat',
		verdictTone: '',
		hasTranscript: false
	};
	const year = { year: '2027', revenue: figure, revenueGrowth: '5%', eps: '1', priceRange: '9' };
	const mounts = {
		compare: () =>
			render(CompareTab, {
				symbol: 'NVDA',
				portfolio: '',
				vm: {
					hasData: true,
					selectedPeer: 'AMD',
					peers: [{ symbol: 'AMD', selected: true }],
					rows: [{ label: 'Price', primary: figure, peer: '1.00' }]
				} as never
			}),
		earnings: () =>
			render(EarningsTab, {
				vm: {
					symbol: 'NVDA',
					earnings: { hasData: true, trouble: '', streakHeadline: '', events: [event, event] }
				} as never
			}),
		forecast: () =>
			render(ForecastTab, {
				vm: {
					hasData: true,
					trouble: '',
					chart: null,
					scenarios: [{ kind: 'Base', years: [year] }]
				}
			} as never),
		analysis: () =>
			render(AnalysisTab, {
				vm: {
					...emptyAnalysisTab(),
					hasData: true,
					kpis: [{ label: 'Price', value: figure, hint: '', tone: '' }],
					dcfBand: { ...emptyDCFBand(), hasData: true, currentLabel: figure }
				}
			} as never),
		statements: () => render(StatementTable, { rows: [{ label: 'Total assets', value: figure }] })
	};

	it.each(Object.entries(mounts))('and are all visible at once (%s)', async (_name, mount) => {
		const { container } = await mount();
		expect(container.textContent).toContain(figure);
		// A reveal starts a frame after the mount.
		for (let i = 0; i < 3; i++) {
			expect(container.getAnimations({ subtree: true })).toEqual([]);
			for (const element of container.querySelectorAll<HTMLElement>('*')) {
				expect(element.style.opacity).toBe('');
				expect(getComputedStyle(element).opacity).not.toBe('0');
			}
			await new Promise(requestAnimationFrame);
		}
	});
});

it('the comparison shows both companies on a phone', async () => {
	const { innerWidth, innerHeight } = window;
	await page.viewport(390, 900);
	await render(CompareTab, {
		symbol: 'NVDA',
		portfolio: '',
		vm: {
			hasData: true,
			trouble: '',
			peers: [{ symbol: 'GOOGL', companyName: 'Alphabet', selected: true }],
			selectedPeer: 'GOOGL',
			rows: [
				{ label: 'TTM revenue growth', primary: '93.3%', peer: '107.1%' },
				{ label: 'DCF base', primary: '$1,262.46', peer: '$1,034.25' }
			],
			chart: null
		}
	});
	const table = document.querySelector('table')!;
	const holder = table.parentElement!;
	expect(holder.scrollWidth).toBe(holder.clientWidth);
	expect([...table.querySelectorAll('th')].map((th) => th.textContent)).toEqual([
		'Metric',
		'NVDA',
		'GOOGL'
	]);
	await page.viewport(innerWidth, innerHeight);
});

describe('a forecast that comes later', () => {
	const forecast = (kind: string, over: Partial<ForecastTabVM> = {}): ForecastTabVM => ({
		hasData: true,
		trouble: '',
		scenarios: [{ kind, years: [] }],
		chart: null,
		currency: null,
		...over
	});
	const failed = forecast('', { hasData: false, trouble: 'failed', scenarios: [] });
	const props = (from: Promise<ForecastTabVM> | ForecastTabVM, symbol = 'NVDA') =>
		({ vm: { symbol, analysis: emptyAnalysisTab() }, forecast: from }) as never;
	const waiting = page.getByText('Loading…');

	const FAILED = 'This part did not load.';
	const part = () => document.querySelector('#forecast')!.closest('section')!;
	const top = () => document.querySelector('#forecast')!.getBoundingClientRect().top;
	/** What is left empty under what the part shows. */
	const empty = () => {
		const last = [...part().querySelectorAll('p, svg, .glass-card')].map(
			(e) => e.getBoundingClientRect().bottom
		);
		return Math.round(part().getBoundingClientRect().bottom - Math.max(...last));
	};
	const frame = () =>
		new Promise((done) => {
			requestAnimationFrame(() => setTimeout(done, 20));
		});

	describe('holds its place', () => {
		const answers = [
			['a failure', failed],
			['a refusal', { ...failed, trouble: 'refused' as const }],
			['a short answer', forecast('Short')]
		] as const;
		beforeEach(() => page.viewport(1000, 600));

		it.each(answers)('only until it is here (%s)', async (_name, answer) => {
			const late = held<ForecastTabVM>();
			await render(ValuationTab, props(late.promise));
			window.scrollTo(0, 0);
			const before = top();
			expect(part().offsetHeight).toBeGreaterThanOrEqual(420);
			late.settle(answer);
			await expect.element(waiting).not.toBeInTheDocument();
			await frame();
			expect(top()).toBe(before);
			expect(empty()).toBeLessThan(10);
		});

		it.each(answers)(
			'under a link that led to it, until the reader leaves (%s)',
			async (...row) => {
				const late = held<ForecastTabVM>();
				await render(ValuationTab, props(late.promise));
				document.querySelector('#forecast')!.scrollIntoView();
				await frame();
				const before = top();
				expect(before).toBeLessThan(200);
				late.settle(row[1]);
				await expect.element(waiting).not.toBeInTheDocument();
				await frame();
				expect(top()).toBe(before);

				window.scrollBy(0, -60);
				await frame();
				expect(Math.round(top() - before)).toBe(60);
				window.scrollTo(0, 0);
				await frame();
				expect(empty()).toBeLessThan(10);
			}
		);

		// A browser that opens the address goes to the link when all of it is here.
		it('until the page has loaded, for the link in its address', async () => {
			const state = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
			const late = held<ForecastTabVM>();
			await render(ValuationTab, props(late.promise));
			window.scrollTo(0, 0);
			late.settle(failed);
			await expect.element(waiting).not.toBeInTheDocument();
			await frame();
			document.querySelector('#forecast')!.scrollIntoView();
			const landed = top();
			expect(landed).toBeLessThan(200);
			state.mockRestore();
			window.dispatchEvent(new Event('load'));
			await frame();
			expect(top()).toBe(landed);
			window.scrollTo(0, 0);
			await frame();
			expect(empty()).toBeLessThan(10);
		});
	});

	it('says that it did not load when the connection breaks', async () => {
		await render(ValuationTab, props(Promise.reject(new Error('broken'))));
		await expect.element(page.getByText(FAILED)).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
		await expect.element(waiting).not.toBeInTheDocument();
	});

	it('is given up a little after the server would have, and still shown when it comes', async () => {
		const timers: { run: () => void; after: number }[] = [];
		const real = window.setTimeout;
		vi.spyOn(window, 'setTimeout').mockImplementation(((run: () => void, after = 0) => {
			if (after >= 30_000) timers.push({ run, after });
			return real(run, after);
		}) as never);
		const late = held<ForecastTabVM>();
		await render(ValuationTab, props(late.promise));
		vi.mocked(window.setTimeout).mockRestore();
		expect(timers).toHaveLength(1);
		expect(timers[0].after).toBeGreaterThan(30_000);
		expect(timers[0].after).toBeLessThanOrEqual(40_000);
		await expect.element(waiting).toBeInTheDocument();
		timers[0].run();
		await expect.element(page.getByText(FAILED)).toBeInTheDocument();
		late.settle(forecast('Late'));
		await expect.element(page.getByText('Late scenario')).toBeInTheDocument();
		await expect.element(page.getByText(FAILED)).not.toBeInTheDocument();
	});

	it('has tables that the keyboard can scroll on a phone', async () => {
		await page.viewport(390, 844);
		const [revenue, revenueGrowth, eps] = ['$200B', '+20.00%', '$5.00'];
		const year = { year: '2027', revenue, revenueGrowth, eps, priceRange: '$100.00 - $180.00' };
		await render(
			ValuationTab,
			props(forecast('', { scenarios: [{ kind: 'Base', years: [year] }] }))
		);
		const table = page.getByRole('region', { name: 'Base scenario' });
		await expect.element(table).toHaveAttribute('tabindex', '0');
		const wrap = table.element() as HTMLElement;
		wrap.focus();
		await userEvent.keyboard('{End}{ArrowRight>20/}');
		await vi.waitFor(() =>
			expect(wrap.querySelector('th:last-child')!.getBoundingClientRect().right).toBeLessThan(391)
		);
		expect(window.scrollX).toBe(0);
	});

	it('never shows that of another stock, and keeps its own while it loads again', async () => {
		const first = held<ForecastTabVM>();
		const view = await render(ValuationTab, props(first.promise));
		const second = held<ForecastTabVM>();
		await view.rerender(props(second.promise, 'AMD'));
		second.settle(forecast('Second'));
		await expect.element(page.getByText('Second scenario')).toBeInTheDocument();
		first.settle(forecast('First'));
		await first.promise;
		await expect.element(page.getByText('First scenario')).not.toBeInTheDocument();

		const third = held<ForecastTabVM>();
		await view.rerender(props(third.promise, 'AMD'));
		await expect.element(page.getByText('Second scenario')).toBeInTheDocument();
		third.settle(failed);
		await userEvent.click(page.getByRole('button', { name: 'Try again' }));
		expect(nav.invalidateAll).toHaveBeenCalledOnce();
		// What failed makes room.
		await view.rerender(props(held<ForecastTabVM>().promise, 'AMD'));
		await expect.element(waiting).toBeInTheDocument();
	});
});
