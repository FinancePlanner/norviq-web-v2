import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import DipList from './DipList.svelte';
import { distances, item } from './fixtures.js';
import type { DipsVM } from './load.server.js';
import type { DipItemDTO, DipRef, DipScope } from './types.js';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const list = (items: DipItemDTO[]): DipsVM => ({
	state: 'ok',
	list: { asOf: '2026-12-18', items }
});
const open = async (
	vm: DipsVM,
	{ ref = 'sma200', scope = 'holdings' }: { ref?: DipRef; scope?: DipScope } = {}
) => {
	const onref = vi.fn<(ref: DipRef) => void>();
	const screen = await render(DipList, { dips: Promise.resolve(vm), scope, ref, onref });
	return { screen, onref };
};

/** The symbols of a table, top to bottom. */
const rows = (root: Element, title: string) => {
	const section = [...root.querySelectorAll('section')].find(
		(s) => s.querySelector('h2')?.textContent === title
	);
	return [...(section?.querySelectorAll('tbody tr') ?? [])].map(
		(tr) => tr.querySelector('strong')?.textContent
	);
};

const nearHigh = distances(-0.02);
nearHigh.high52w = -0.4;
const three = list([
	item('UP', 0.12, { cadenceZone: 'x2' }),
	item('LOW', -0.02, { distances: nearHigh, name: 'Low Inc' }),
	item('DEEP', -0.2, { cadenceZone: 'x3' })
]);

it('draws both groups, the deepest first, each row linking to the stock and its news', async () => {
	const { screen } = await open(three);
	await expect
		.element(screen.getByRole('status'))
		.toHaveTextContent('2 of 3 are below their 200-day average');
	expect(rows(screen.container, 'Below')).toEqual(['DEEP', 'LOW']);
	expect(rows(screen.container, 'At or above')).toEqual(['UP']);
	await expect
		.element(screen.getByRole('link', { name: 'LOW Low Inc' }))
		.toHaveAttribute('href', '/portfolio/LOW');
	await expect
		.element(screen.getByRole('link', { name: 'News LOW' }))
		.toHaveAttribute('href', '/portfolio/LOW/news');
	await expect.element(screen.getByText('Close of 18 Dec 2026')).toBeVisible();
});

it('says the distance in words, and hides the sign, the bar and the line', async () => {
	const { screen } = await open(three);
	await expect
		.element(screen.getByRole('row', { name: /DEEP/ }).getByRole('cell', { name: '20.0% below' }))
		.toBeVisible();
	const row = screen.getByRole('row', { name: /DEEP/ }).element();
	expect(row.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
	expect(row.querySelector('[data-bar]')?.closest('[aria-hidden="true"]')).not.toBeNull();
});

it('offers 11 comparisons in three groups', async () => {
	const { screen } = await open(three, { ref: 'm1' });
	const select = screen.getByRole('combobox', { name: 'Compare with' });
	await expect.element(select).toHaveValue('m1');
	expect(select.element().querySelectorAll('option')).toHaveLength(11);
	expect(select.element().querySelectorAll('optgroup')).toHaveLength(3);
});

it('sorts again for another comparison', async () => {
	const { screen, onref } = await open(three);
	await screen.getByRole('combobox').selectOptions('52-week high');
	expect(onref.mock.calls).toEqual([['high52w']]);
	await screen.rerender({ ref: 'high52w' });
	await expect
		.element(screen.getByRole('status'))
		.toHaveTextContent('2 of 3 are below their 52-week high');
	expect(rows(screen.container, 'Below')).toEqual(['LOW', 'DEEP']);
});

it('shows a badge only where there is a zone', async () => {
	const { screen } = await open(three);
	await expect.element(screen.getByRole('row', { name: /DEEP/ })).toHaveTextContent('3x');
	expect(screen.getByRole('row', { name: /LOW/ }).element().textContent).not.toContain('Zone:');
});

it('shows a row’s own date when it is another day', async () => {
	const { screen } = await open(
		list([item('AAA', -0.1), item('OLDER', -0.2, { asOf: '2026-12-17' })])
	);
	await expect.element(screen.getByRole('row', { name: /OLDER/ })).toHaveTextContent('17 Dec 2026');
	expect(screen.getByRole('row', { name: /AAA/ }).element().textContent).not.toContain('18 Dec');
});

it('lists apart what it cannot rank, and links to it', async () => {
	const { screen } = await open(
		list([
			item('SHORT', null, { sessions: 64 }),
			item('OLD', -0.3, { status: 'stale', asOf: '2026-12-02' }),
			item('NEXT', null, { status: 'waiting', close: undefined })
		])
	);
	for (const [title, symbol, note] of [
		['Not enough prices for this comparison', 'SHORT', '64 trading days'],
		['Old price', 'OLD', 'Close of 2 Dec 2026'],
		['Waiting for prices', 'NEXT', 'New stocks get their price history once a day.']
	]) {
		const section = screen.getByRole('region', { name: title });
		await expect.element(section).toHaveTextContent(note);
		await expect
			.element(section.getByRole('link', { name: symbol }))
			.toHaveAttribute('href', `/portfolio/${symbol}`);
	}
	expect(screen.container.querySelector('table')).toBeNull();
	expect(screen.getByRole('status').element().textContent?.trim()).toBe('');
});

it('has an empty state for each list', async () => {
	const holdings = await open(list([]));
	await expect.element(holdings.screen.getByText('No holdings yet')).toBeVisible();
	await holdings.screen.unmount();
	const watchlist = await open(list([]), { scope: 'watchlist' });
	await expect.element(watchlist.screen.getByText('Your watchlist is empty')).toBeVisible();
	await expect
		.element(watchlist.screen.getByRole('link', { name: 'Open your watchlist' }))
		.toHaveAttribute('href', '/portfolio/watchlist');
});

it('offers a retry on the same list and comparison after an error', async () => {
	const { screen } = await open(
		{ state: 'error', list: null },
		{ scope: 'watchlist', ref: 'high52w' }
	);
	await expect.element(screen.getByRole('alert')).toHaveTextContent("Couldn't load Dip Finder");
	const retry = screen.getByRole('link', { name: 'Try again' });
	await expect.element(retry).toHaveAttribute('href', '/dip-finder?scope=watchlist&ref=high52w');
	// A same-URL link does not rerun the load in the client router: reload the page.
	await expect.element(retry).toHaveAttribute('data-sveltekit-reload');
});

it('writes Portuguese, the closing price and the high included', async () => {
	app.page.data.locale = 'pt-PT';
	try {
		const { screen } = await open(three, { ref: 'high52w' });
		await expect
			.element(screen.getByRole('columnheader', { name: 'Preço de fecho' }).first())
			.toBeVisible();
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('2 de 3 estão abaixo do máximo de 52 semanas');
		expect([...screen.container.querySelectorAll('optgroup')].map((group) => group.label)).toEqual([
			'Preço médio',
			'Preço máximo',
			'Variação em'
		]);
	} finally {
		app.page.data.locale = 'en';
	}
});
