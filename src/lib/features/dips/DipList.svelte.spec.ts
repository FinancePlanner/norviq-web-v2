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
		.element(
			screen
				.getByRole('row', { name: /DEEP/ })
				.getByRole('cell', { name: '20.0% below', exact: true })
		)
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

it('calls the column a change when it compares with an earlier day', async () => {
	const { screen } = await open(three);
	const column = (name: string) => screen.getByRole('columnheader', { name, exact: true });
	await expect.element(column('Distance').first()).toBeVisible();
	await screen.rerender({ ref: 'm1' });
	await expect.element(column('Change').first()).toBeVisible();
	expect(column('Distance').elements()).toHaveLength(0);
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
		['Waiting for prices', 'NEXT', "We don't have checked prices for these yet."]
	]) {
		const section = screen.getByRole('region', { name: title });
		await expect.element(section).toHaveTextContent(note);
		await expect
			.element(section.getByRole('link', { name: symbol }))
			.toHaveAttribute('href', `/portfolio/${symbol}`);
	}
	expect(screen.container.querySelector('table')).toBeNull();
	await expect
		.element(screen.getByRole('status'))
		.toHaveTextContent('None of these can be compared yet');
});

it('says nothing about a comparison while every stock waits', async () => {
	const { screen } = await open(
		list([item('NEXT', null, { status: 'waiting', close: undefined })])
	);
	await expect.element(screen.getByText('Waiting for prices')).toBeVisible();
	const status = screen.getByRole('status').element();
	expect(status.textContent?.trim()).toBe('');
	// Out of the page's rhythm, so the first card keeps one gap to the controls.
	expect(status.closest('.sr-only')).not.toBeNull();
});

it('keeps one status element while another list loads, and never shows the old count', async () => {
	const { screen } = await open(three);
	const status = screen.getByRole('status');
	await expect.element(status).toHaveTextContent('2 of 3 are below');
	const element = status.element();
	let arrive: (vm: DipsVM) => void = () => {};
	await screen.rerender({
		scope: 'watchlist',
		dips: new Promise<DipsVM>((resolve) => {
			arrive = resolve;
		})
	});
	await expect.element(status).toHaveTextContent(/^$/);
	expect(screen.container.querySelector('table')).toBeNull();
	// Loading, not failed; and the sentence keeps its line, so nothing jumps.
	expect(screen.container.querySelector('[aria-busy="true"]')).not.toBeNull();
	expect(screen.container.querySelector('[role="alert"]')).toBeNull();
	expect(element.closest('.sr-only')).toBeNull();
	arrive(list([item('ONE', -0.1)]));
	await expect.element(status).toHaveTextContent('1 of 1 is below its 200-day average');
	expect(status.element()).toBe(element);
});

it('keeps the list up while the same one is read again', async () => {
	const { screen } = await open(three);
	await expect.element(screen.getByRole('status')).toHaveTextContent('2 of 3 are below');
	const table = screen.container.querySelector('table');
	let arrive: (vm: DipsVM) => void = () => {};
	await screen.rerender({
		dips: new Promise<DipsVM>((resolve) => {
			arrive = resolve;
		})
	});
	expect(screen.container.querySelector('[aria-busy="true"]')).toBeNull();
	expect(screen.container.querySelector('table')).toBe(table);
	arrive(list([item('ONE', -0.1)]));
	await expect.element(screen.getByRole('status')).toHaveTextContent('1 of 1');
	expect(rows(screen.container, 'Below')).toEqual(['ONE']);
});

it('ignores a list that arrives after another was asked for', async () => {
	let late: (vm: DipsVM) => void = () => {};
	const { screen } = await open(three);
	await screen.rerender({
		dips: new Promise<DipsVM>((resolve) => {
			late = resolve;
		})
	});
	await screen.rerender({ dips: Promise.resolve(list([item('ONE', -0.1)])) });
	await expect.element(screen.getByRole('status')).toHaveTextContent('1 of 1');
	late(three);
	await new Promise((resolve) => {
		setTimeout(resolve, 20);
	});
	await expect.element(screen.getByRole('status')).toHaveTextContent('1 of 1');
});

it('lets the keyboard scroll a table, under the table’s name', async () => {
	const { screen } = await open(three);
	const box = screen.getByRole('region', { name: 'Below', exact: true });
	await expect.element(box).toHaveAttribute('tabindex', '0');
	expect(box.element().querySelector('table')).not.toBeNull();
});

it('leaves a link’s focus ring whole inside the box, which clips', async () => {
	const { screen } = await open(three);
	const box = screen.getByRole('region', { name: 'Below', exact: true }).element();
	// The page's ring is a 2px line, 2px away from the link.
	const ring = 4;
	const edge = box.getBoundingClientRect();
	for (const link of box.querySelectorAll('tbody tr:last-child th a')) {
		const { left, bottom } = link.getBoundingClientRect();
		expect(left - edge.left).toBeGreaterThanOrEqual(ring);
		expect(edge.bottom - bottom).toBeGreaterThanOrEqual(ring);
	}
	for (const link of box.querySelectorAll('tbody td:last-child')) {
		const { right } = link.getBoundingClientRect();
		const room = parseFloat(getComputedStyle(link).paddingRight);
		expect(room).toBeGreaterThanOrEqual(ring);
		expect(right - edge.left).toBeLessThanOrEqual(box.scrollWidth + 1);
	}
	// A property of that name here would take the ring's colour away.
	expect(getComputedStyle(box).getPropertyValue('--ring')).toBe(
		getComputedStyle(document.documentElement).getPropertyValue('--ring')
	);
});

it('draws a short history over its own share of six months', async () => {
	const half = Array.from({ length: 21 }, (_, i) => 100 + i);
	const whole = Array.from({ length: 42 }, (_, i) => 100 + i);
	const { screen } = await open(
		list([item('HALF', -0.2, { trend: half }), item('WHOLE', -0.1, { trend: whole })])
	);
	await expect.element(screen.getByRole('row', { name: /HALF/ })).toBeVisible();
	const box = (name: RegExp) => {
		const svg = screen.getByRole('row', { name }).element().querySelector('svg')!;
		const path = svg.querySelector('path')!.getBoundingClientRect();
		const { left, right } = svg.getBoundingClientRect();
		// The dot marks the newest close: on the line's end, inside the drawing.
		const dot = svg.querySelector('circle')!.getBoundingClientRect();
		expect(Math.abs((dot.left + dot.right) / 2 - path.right)).toBeLessThan(1);
		expect(dot.right).toBeLessThanOrEqual(right);
		return { start: path.left - left, end: right - path.right, width: path.width };
	};
	const [short, full] = [box(/HALF/), box(/WHOLE/)];
	expect(short.width / full.width).toBeCloseTo(20 / 41, 1);
	// Both end today, at the right.
	expect(Math.abs(short.end - full.end)).toBeLessThan(1);
	expect(short.start).toBeGreaterThan(full.start + 20);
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
