import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';

const app = vi.hoisted(() => ({ locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		},
		url: new URL('http://x/portfolio')
	}
}));

// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { ensureECharts } from '#lib/charts/loader.js';
import HeroCard from './HeroCard.svelte';
import HoldingsTable from './HoldingsTable.svelte';
import source from './HoldingsTable.svelte?raw';
import { HOLDINGS_SORT_KEY } from './sort.js';
import type { HoldingsViewModel, PositionRowVM } from './types.js';

function row(symbol: string, over: Partial<PositionRowVM> = {}): PositionRowVM {
	return {
		id: 'id-' + symbol.toLowerCase(),
		symbol,
		sentiment: { hasReading: false, label: 'No chatter' },
		subtitle: 'Holding',
		sharesRaw: '4',
		buyPriceRaw: '10.00',
		buyDate: '2026-01-02',
		notes: '',
		costBasis: '$40.00',
		hasPrice: true,
		marketValue: '$48.00',
		lastPrice: '$12.00',
		netChg: '+$0.50',
		chgPct: '+1.00%',
		changePositive: true,
		todayGL: '+$2.00',
		totalGL: '+$8.00',
		totalGLPct: '+20.00%',
		totalPositive: true,
		weightPct: '30.0%',
		rawGain: 8,
		rawWeight: 30,
		volume: '-',
		category: 'stock',
		targetAlertPrice: '',
		targetAlertID: '',
		targetAlertDirection: '',
		detailURL: '/portfolio/' + symbol.toLowerCase(),
		...over
	};
}

const positions = [
	row('AAA', { rawGain: 1, rawWeight: 20, weightPct: '20.0%' }),
	row('BBB', {
		category: 'etf',
		rawGain: 9,
		rawWeight: 50,
		weightPct: '50.0%',
		targetAlertPrice: '$99.00',
		targetAlertID: 'alert-1'
	}),
	row('CCC', {
		hasPrice: false,
		lastPrice: 'No price',
		marketValue: '—',
		chgPct: '—',
		todayGL: '—',
		totalGL: '—',
		totalGLPct: '—',
		weightPct: '—',
		rawGain: 0,
		rawWeight: 0
	})
];

const assetFilters = [
	{ id: 'all', label: 'All' },
	{ id: 'stock', label: 'Stocks' },
	{ id: 'etf', label: 'ETFs' }
];

function props(over: Record<string, unknown> = {}) {
	return {
		positions,
		assetFilters,
		updatedAt: '',
		isPro: true,
		rangeKey: '1M',
		importHref: '/portfolio/import',
		onadd: vi.fn<() => void>(),
		onaction: vi.fn<(url: string) => void>(),
		ondelete: vi.fn<(url: string) => void>(),
		...over
	};
}

const table = () => document.querySelector<HTMLTableElement>('table')!;
const list = () => document.querySelector<HTMLUListElement>('ul.holdings-list')!;
const shown = (el: Element) => el.getBoundingClientRect().height > 0;
const bodyRows = () => [...table().querySelectorAll('tbody tr')];
const symbols = () => bodyRows().map((tr) => tr.getAttribute('data-symbol'));
const tableRow = (symbol: string) => table().querySelector(`tr[data-symbol="${symbol}"]`)!;
const cells = (symbol: string) =>
	[...tableRow(symbol).querySelectorAll('td')].map((td) => td.textContent.trim());
const heading = (name: string) =>
	[...table().querySelectorAll('thead th')].find((th) => th.textContent.trim() === name)!;
const hit = (el: Element) => {
	const b = el.getBoundingClientRect();
	return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)!;
};

const { innerWidth, innerHeight } = window;
beforeEach(async () => {
	app.locale = 'en';
	localStorage.removeItem(HOLDINGS_SORT_KEY);
	await page.viewport(1280, 900);
});
afterEach(() => page.viewport(innerWidth, innerHeight));

describe('HoldingsTable on a desktop', () => {
	it('is a real table with a heading per column and a row heading per holding', async () => {
		await render(HoldingsTable, props());
		expect(shown(table())).toBe(true);
		expect(shown(list())).toBe(false);
		const headings = [...table().querySelectorAll('thead th')].map((th) => th.textContent.trim());
		expect(headings).toEqual([
			'Holding',
			'Price',
			'Shares',
			'Value',
			'Today',
			'Total gain',
			'% of portfolio',
			'Actions'
		]);
		expect(bodyRows()).toHaveLength(3);
		for (const tr of bodyRows()) expect(tr.querySelector('th')!.getAttribute('scope')).toBe('row');
		expect(cells('AAA')[0]).toBe('$12.00');
		expect(cells('AAA')[1]).toMatch(/^4\s*Cost \$40\.00$/);
		expect(cells('AAA')[2]).toBe('$48.00');
		expect(cells('AAA')[5]).toBe('20.0%');
	});

	it('opens the stock from anywhere on the row, and keeps the menu clickable', async () => {
		await render(HoldingsTable, props());
		const link = tableRow('AAA').querySelector('a')!;
		expect(link.getAttribute('href')).toBe('/portfolio/aaa');
		for (const td of [...tableRow('AAA').querySelectorAll('td')].slice(0, 6))
			expect(hit(td).closest('a')).toBe(link);
		const button = tableRow('AAA').querySelector('button')!;
		expect(hit(button).closest('button')).toBe(button);
		expect(button.getAttribute('aria-label')).toBe('Actions for AAA');
	});

	it('sorts from the column headings, says so with aria-sort, and remembers it', async () => {
		const first = await render(HoldingsTable, props());
		expect(symbols()).toEqual(['AAA', 'BBB', 'CCC']);
		expect(heading('Holding').getAttribute('aria-sort')).toBe('ascending');
		await userEvent.click(heading('Total gain').querySelector('button')!);
		expect(symbols()).toEqual(['BBB', 'AAA', 'CCC']);
		expect(heading('Total gain').getAttribute('aria-sort')).toBe('descending');
		expect(heading('Holding').hasAttribute('aria-sort')).toBe(false);
		expect(localStorage.getItem(HOLDINGS_SORT_KEY)).toBe('gains');
		await first.unmount();

		await render(HoldingsTable, props());
		expect(symbols()).toEqual(['BBB', 'AAA', 'CCC']);
		expect(heading('Total gain').getAttribute('aria-sort')).toBe('descending');
	});

	it('reads a stored "weight" choice as the share column', async () => {
		localStorage.setItem(HOLDINGS_SORT_KEY, 'weight');
		await render(HoldingsTable, props());
		expect(heading('% of portfolio').getAttribute('aria-sort')).toBe('descending');
		expect(symbols()).toEqual(['BBB', 'AAA', 'CCC']);
	});

	it('filters by asset type and counts every holding', async () => {
		await render(HoldingsTable, props());
		await expect.element(page.getByRole('heading', { name: '3 holdings' })).toBeInTheDocument();
		await userEvent.click(page.getByRole('button', { name: 'ETFs' }));
		expect(symbols()).toEqual(['BBB']);
		await expect
			.element(page.getByRole('button', { name: 'ETFs' }))
			.toHaveAttribute('aria-pressed', 'true');
	});

	it('says "No price" and shows no figure for a holding nothing prices', async () => {
		await render(HoldingsTable, props());
		const [price, , ...figures] = cells('CCC').slice(0, 6);
		expect(price).toBe('No price');
		expect(figures).toEqual(['—', '—', '—', '—']);
	});

	it('shows a set alert price in the row', async () => {
		await render(HoldingsTable, props());
		expect(tableRow('BBB').textContent).toContain('$99.00');
	});

	it('offers edit, sell, alert and delete per row', async () => {
		const p = props({ rangeKey: '1Y' });
		await render(HoldingsTable, p);
		const open = () => userEvent.click(tableRow('BBB').querySelector('button')!);
		const item = (name: string) => page.getByRole('button', { name });

		await open();
		await expect.element(item('Edit price alert')).toBeInTheDocument();
		await userEvent.click(item('Edit').first());
		await open();
		await userEvent.click(item('Sell'));
		await open();
		await userEvent.click(item('Edit price alert'));
		expect(p.onaction.mock.calls.map((c) => c[0])).toEqual([
			'/portfolio/positions/id-bbb/edit?range=1Y',
			'/portfolio/positions/id-bbb/sell?range=1Y',
			'/portfolio/positions/id-bbb/alert?range=1Y'
		]);

		const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
		await open();
		await userEvent.click(item('Delete position'));
		expect(p.ondelete).not.toHaveBeenCalled();
		await open();
		await userEvent.click(item('Delete position'));
		expect(confirm).toHaveBeenLastCalledWith('Delete this position from your portfolio?');
		expect(p.ondelete).toHaveBeenCalledWith('/portfolio/positions/id-bbb?range=1Y');
		confirm.mockRestore();
	});

	it('asks with the portfolio named in the address', async () => {
		const p = props({ rangeKey: '1Y', portfolioKey: 'p 2' });
		await render(HoldingsTable, p);
		const open = () => userEvent.click(tableRow('BBB').querySelector('button')!);
		await open();
		await userEvent.click(page.getByRole('button', { name: 'Sell' }));
		expect(p.onaction).toHaveBeenCalledWith(
			'/portfolio/positions/id-bbb/sell?portfolio=p+2&range=1Y'
		);
		const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
		await open();
		await userEvent.click(page.getByRole('button', { name: 'Delete position' }));
		expect(p.ondelete).toHaveBeenCalledWith('/portfolio/positions/id-bbb?portfolio=p+2&range=1Y');
		confirm.mockRestore();
	});

	it('lets a click on the sentiment badge open the stock', async () => {
		const badged = row('AAA', {
			sentiment: { hasReading: true, label: 'Positive', scoreLabel: '+20' }
		});
		await render(HoldingsTable, props({ positions: [badged] }));
		const badge = [...tableRow('AAA').querySelectorAll('span')].find(
			(s) => s.textContent === 'Positive'
		)!;
		expect(hit(badge).closest('a')).toBe(tableRow('AAA').querySelector('a'));
	});

	it('leaves a zero change neutral', async () => {
		const flat = row('AAA', {
			todayGL: '$0.00',
			chgPct: '0.00%',
			totalGL: '$0.00',
			totalGLPct: '0.00%'
		});
		await render(HoldingsTable, props({ positions: [flat] }));
		for (const el of tableRow('AAA').querySelectorAll('td div'))
			expect(el.className).not.toMatch(/color-(gain|loss)/);
	});

	it('gives the sort arrow a fallback without alternative text', () => {
		// Browsers that do not know `content: … / ''` drop the whole declaration.
		for (const arrow of ['2191', '2193'])
			expect(source).toMatch(
				new RegExp(`content: ' \\\\${arrow}';\\s+content: ' \\\\${arrow}' / '';`)
			);
	});

	it('says in one line that a filter matches nothing', async () => {
		const stocksOnly = [row('AAA')];
		await render(HoldingsTable, props({ positions: stocksOnly }));
		await userEvent.click(page.getByRole('button', { name: 'ETFs' }));
		expect(document.querySelector('table')).toBeNull();
		await expect.element(page.getByText('No holdings match this filter.')).toBeVisible();
	});

	it('says so in Portuguese too', async () => {
		app.locale = 'pt-PT';
		await render(HoldingsTable, props({ positions: [row('AAA')] }));
		await userEvent.click(page.getByRole('button', { name: 'ETFs' }));
		await expect
			.element(page.getByText('Nenhuma posição corresponde a este filtro.'))
			.toBeVisible();
	});

	it('keeps an open menu modal and on its holding when a poll reorders the rows', async () => {
		localStorage.setItem(HOLDINGS_SORT_KEY, 'gains');
		const onaction = vi.fn<(row: PositionRowVM, path: string) => void>();
		const at = (aaa: number, bbb: number) => [
			row('AAA', { rawGain: aaa }),
			row('BBB', { rawGain: bbb })
		];
		const view = await render(HoldingsTable, props({ positions: at(2, 1), onaction }));
		await userEvent.click(tableRow('AAA').querySelector('button')!);
		await view.rerender({ positions: at(1, 2) });
		const menu = tableRow('AAA').querySelector('dialog')!;
		expect(!menu.open || menu.matches(':modal')).toBe(true);
		expect(document.querySelectorAll('dialog[open]')).toHaveLength(menu.open ? 1 : 0);
	});

	it('closes the menu on Escape and gives the trigger the focus back', async () => {
		await render(HoldingsTable, props());
		const trigger = tableRow('AAA').querySelector('button')!;
		const menu = () => tableRow('AAA').querySelector('dialog')!;
		trigger.focus();
		await userEvent.keyboard('{Enter}');
		expect(menu().open).toBe(true);
		expect(menu().matches(':modal')).toBe(true);
		expect(document.activeElement!.textContent!.trim()).toBe('Edit');
		expect(menu().getAttribute('aria-labelledby')).toBe(trigger.id);
		await userEvent.keyboard('{Escape}');
		await vi.waitFor(() => expect(menu().open).toBe(false));
		expect(document.activeElement).toBe(trigger);
	});

	it('keeps the menu on screen, and closes it on a backdrop click, scroll and resize', async () => {
		await page.viewport(1280, 260);
		await render(HoldingsTable, props());
		const trigger = tableRow('CCC').querySelector('button')!;
		const menu = tableRow('CCC').querySelector('dialog')!;
		const open = async () => {
			await userEvent.click(trigger);
			expect(menu.open).toBe(true);
		};
		await open();
		const box = menu.getBoundingClientRect();
		expect(box.top).toBeGreaterThanOrEqual(0);
		expect(box.left).toBeGreaterThanOrEqual(0);
		expect(box.right).toBeLessThanOrEqual(window.innerWidth);
		expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
		menu.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 1, clientY: 1 }));
		expect(menu.open).toBe(false);
		await open();
		window.dispatchEvent(new Event('resize'));
		await vi.waitFor(() => expect(menu.open).toBe(false));
		await open();
		document.dispatchEvent(new Event('scroll'));
		await vi.waitFor(() => expect(menu.open).toBe(false));
	});

	it('speaks European Portuguese', async () => {
		app.locale = 'pt-PT';
		await render(HoldingsTable, props());
		expect(cells('CCC')[0]).toBe('Sem preço');
		await expect.element(page.getByRole('heading', { name: '3 posições' })).toBeInTheDocument();
		expect(heading('Ganho total')).toBeTruthy();
		expect(tableRow('AAA').querySelector('button')!.getAttribute('aria-label')).toBe(
			'Ações para AAA'
		);
	});

	it('offers to add or import when there is nothing to list', async () => {
		const p = props({ positions: [] });
		await render(HoldingsTable, p);
		expect(document.querySelector('table')).toBeNull();
		await userEvent.click(page.getByRole('button', { name: 'Add position' }));
		expect(p.onadd).toHaveBeenCalled();
		await expect
			.element(page.getByRole('link', { name: 'Import from broker' }))
			.toHaveAttribute('href', '/portfolio/import');
	});
});

describe('HoldingsTable on a phone', () => {
	beforeEach(() => page.viewport(390, 844));

	it('is a list: ticker and shares left, value and today right', async () => {
		await render(HoldingsTable, props());
		expect(shown(table())).toBe(false);
		expect(shown(list())).toBe(true);
		const item = list().querySelector('li[data-symbol="AAA"]')!;
		const box = (text: string) =>
			[...item.querySelectorAll('span')]
				.find((s) => s.textContent.trim() === text)!
				.getBoundingClientRect();
		expect(box('4 shares').left).toBeLessThan(box('$48.00').left);
		expect(box('+$2.00 (+1.00%) today').right).toBeGreaterThan(box('AAA').right);
		expect(list().querySelector('li[data-symbol="CCC"]')!.textContent).toContain('No price');
		expect(list().querySelector('li[data-symbol="BBB"]')!.textContent).toContain('$99.00');
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
	});

	it('keeps the row link, the menu and a sort control', async () => {
		await render(HoldingsTable, props());
		const item = list().querySelector('li[data-symbol="AAA"]')!;
		const link = item.querySelector('a')!;
		expect(hit(item.querySelector('.holdings-figures')!).closest('a')).toBe(link);
		const button = item.querySelector('button')!;
		expect(hit(button).closest('button')).toBe(button);
		expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
		expect(shown(document.querySelector('#portfolio-sort')!.parentElement!)).toBe(true);
	});
});

describe('HeroCard', () => {
	const vm = (over: Record<string, unknown> = {}) =>
		({
			heroLabel: 'Portfolio value',
			totalValue: '$100.00',
			holdingsValue: '$90.00',
			cashBalance: '$10.00',
			costBasis: '$80.00',
			unrealized: { amount: '+$10.00', percent: '+12.50%', direction: 'up' },
			today: null,
			chartLabels: [],
			chartValues: [],
			hero: null,
			sentiment: {
				show: true,
				badge: { hasReading: true, label: 'Neutral', scoreLabel: '+15' },
				coverageLabel: '2 of 3 positions (67%)',
				coverageThin: false,
				coverageFull: false,
				mostBullish: 'Most bullish: AAA',
				mostBearish: 'Most bearish: BBB',
				asOf: ''
			},
			...over
		}) as unknown as HoldingsViewModel;
	const strip = () =>
		Object.fromEntries(
			[...document.querySelectorAll('dl > div')].map((d) => [
				d.querySelector('dt')!.textContent.trim(),
				d.querySelector('dd')!.textContent.replace(/\s+/g, ' ').trim()
			])
		);

	it('shows one strip, with a dash where a figure cannot be known', async () => {
		await render(HeroCard, { vm: vm(), showCadence: true });
		expect(strip()).toEqual({
			Holdings: '$90.00',
			Cash: '$10.00',
			'Cost basis': '$80.00',
			'Unrealized gain': '+$10.00 +12.50%',
			Today: '—Not available'
		});
	});

	it('links to Cadence only when the navigation does, and to sentiment in one line', async () => {
		const first = await render(HeroCard, { vm: vm(), showCadence: true });
		await expect
			.element(page.getByRole('link', { name: /Cadence/ }))
			.toHaveAttribute('href', '/cadence');
		await expect
			.element(page.getByRole('link', { name: /Retail sentiment: Neutral, \+15/ }))
			.toHaveAttribute('href', '/markets/sentiment');
		await first.unmount();

		await render(HeroCard, {
			vm: vm({ sentiment: { show: false, badge: { hasReading: false, label: '' } } }),
			showCadence: false
		});
		expect(document.querySelector('a[href="/cadence"]')).toBeNull();
		expect(document.querySelector('a[href="/markets/sentiment"]')).toBeNull();
	});

	it('gives today’s change and names the holding it leaves out when there is no range change', async () => {
		const hero = {
			delta: null,
			unpricedNote: 'Without CCC: it has no price right now',
			asOfCaption: null,
			mixedCaption: null,
			historyNote: null,
			range: '1M'
		};
		const today = { amount: '−$1.00', percent: '−0.50%', direction: 'down' };
		await render(HeroCard, { vm: vm({ hero, today }), showCadence: false });
		const value = document.querySelector('.holdings-value')!.textContent.replace(/\s+/g, ' ');
		expect(value).toContain('▼ −$1.00 (−0.50%) today');
		expect(value).toContain('Without CCC: it has no price right now');
	});

	it('mentions coverage only when it is partial or thin', async () => {
		const sentiment = (over: Record<string, unknown>) =>
			vm({
				sentiment: {
					show: true,
					badge: { hasReading: true, label: 'Neutral', scoreLabel: '+1' },
					coverageLabel: '3 of 3 positions (100%)',
					coverageThin: false,
					coverageFull: true,
					mostBullish: '',
					mostBearish: '',
					...over
				}
			});
		const text = () => document.querySelector('a[href="/markets/sentiment"]')!.textContent!;
		const full = await render(HeroCard, { vm: sentiment({}), showCadence: false });
		expect(text()).not.toContain('Based on');
		await full.unmount();
		const thin = await render(HeroCard, {
			vm: sentiment({ coverageThin: true }),
			showCadence: false
		});
		expect(text()).toContain('too thin');
		await thin.unmount();
		await render(HeroCard, { vm: sentiment({ coverageFull: false }), showCadence: false });
		expect(text()).toContain('Based on');
	});

	it('sets the chart again only when its data changed, with a hover marker on every point', async () => {
		const withChart = (values: number[]) =>
			vm({ chartLabels: ['Dec 1', 'Dec 2', 'Dec 3'], chartValues: values });
		const view = await render(HeroCard, { vm: withChart([1, 2, 3]), showCadence: false });
		const echarts = await ensureECharts();
		const chart = () =>
			echarts.getInstanceByDom(document.querySelector<HTMLElement>('#portfolio_chart')!);
		await vi.waitFor(() => expect(chart()).toBeDefined(), { timeout: 5000 });
		type Point = { symbolSize: number; itemStyle: { opacity: number } };
		const series = () =>
			(chart()!.getOption() as { series: { data: Point[]; emphasis: unknown }[] }).series[0];
		await vi.waitFor(() => expect(series().data).toHaveLength(3));
		expect(series().data.map((d) => d.symbolSize)).toEqual([8, 8, 8]);
		expect(series().data.map((d) => d.itemStyle.opacity)).toEqual([0, 0, 1]);
		expect(series().emphasis).toMatchObject({ itemStyle: { opacity: 1 } });
		// Asks the theme to colour the hovered line, which else vanishes.
		expect(series().emphasis).toHaveProperty('lineStyle');

		const set = vi.spyOn(chart()!, 'setOption');
		await view.rerender({ vm: withChart([1, 2, 3]) });
		expect(set).not.toHaveBeenCalled();
		await view.rerender({ vm: withChart([1, 2, 4]) });
		await vi.waitFor(() => expect(set).toHaveBeenCalled());
	});
});
