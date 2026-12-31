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
import HeroCard from './HeroCard.svelte';
import HoldingsTable from './HoldingsTable.svelte';
import { HOLDINGS_SORT_KEY } from './sort.js';
import type { HoldingsViewModel, PositionQuoteVM, PositionRowVM } from './types.js';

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
		quotes: new Map<string, PositionQuoteVM>(),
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

	it('takes price, value, today and gain from the poll, but not for an unpriced row', async () => {
		const polled = (id: string): PositionQuoteVM => ({
			id,
			hasPrice: true,
			lastPrice: '$13.00',
			marketValue: '$52.00',
			changePositive: false,
			todayGL: '−$1.00',
			chgPct: '−0.50%',
			totalPositive: true,
			totalGL: '+$12.00',
			totalGLPct: '+30.00%'
		});
		const quotes = new Map(['id-aaa', 'id-ccc'].map((id) => [id, polled(id)]));
		await render(HoldingsTable, props({ quotes, updatedAt: '15:58:00' }));
		expect(cells('AAA')[0]).toBe('$13.00');
		expect(cells('AAA')[2]).toBe('$52.00');
		expect(cells('AAA')[3]).toContain('−$1.00');
		expect(cells('AAA')[4]).toContain('+$12.00');
		expect(cells('CCC')[0]).toBe('No price');
		await expect.element(page.getByText('Updated 15:58:00')).toBeVisible();
	});

	it('keeps a priced row’s figures when a refresh brings no price', async () => {
		const quotes = new Map([
			['id-aaa', { ...positions[0], hasPrice: false, lastPrice: 'No price', marketValue: '—' }]
		]);
		await render(HoldingsTable, props({ quotes }));
		expect(cells('AAA')[0]).toBe('$12.00');
		expect(cells('AAA')[2]).toBe('$48.00');
		expect(tableRow('AAA').textContent).not.toContain('No price');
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
});
