import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page as browser, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';

const app = vi.hoisted(() => ({
	locale: 'en' as 'en' | 'pt-PT',
	page: null as { url: URL } | null
}));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		},
		get url() {
			return app.page?.url;
		}
	}
}));

const nav = vi.hoisted(() => ({
	goto: vi.fn<() => Promise<void>>(),
	invalidateAll: vi.fn<() => Promise<void>>(),
	beforeNavigate: vi.fn<(leave: () => void) => void>()
}));
vi.mock('$app/navigation', () => nav);

// SvelteKit's client is not running here: post the form and hand on the answer.
vi.mock('$app/forms', () => ({
	enhance: (form: HTMLFormElement, submit: () => (answer: { result: unknown }) => void) => {
		form.addEventListener('submit', (event) => {
			event.preventDefault();
			const answered = submit();
			const action = form.getAttribute('action')!;
			void fetch(action, { method: 'POST', body: new FormData(form) }).then(async (res) =>
				answered({ result: res.ok ? await res.json() : { type: 'error' } })
			);
		});
	}
}));

// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { translate } from '#lib/i18n/index.js';
import QueryHarness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import DetailPage from '../DetailPage.svelte';
import type { DetailViewModel, QuoteVM } from '../detail.js';
import type { PriceSeries } from '../price-series.js';
import { closes, detail, held, pro, quote, TODAY } from './__fixtures__/detail.js';

const address = $state({ url: new URL('http://x/portfolio/acme') });

/** What the browser's requests answer; a missing path is a 404. */
let answers: Record<string, unknown> = {};
let asked: { method: string; url: string }[] = [];

beforeEach(async () => {
	await browser.viewport(1440, 900);
	app.page = address;
	address.url = new URL('http://x/portfolio/acme');
	app.locale = 'en';
	answers = { '/portfolio/ACME/quote': quote() };
	nav.goto.mockReset();
	nav.invalidateAll.mockReset();
	nav.beforeNavigate.mockReset();
	asked = [];
	const real = window.fetch;
	vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		// vitest's own requests.
		if (!url.startsWith('/')) return real(input, init);
		asked.push({ method: init?.method ?? 'GET', url });
		const answer = answers[url.split('?')[0]];
		const reply = (body: unknown) =>
			body === undefined ? new Response(null, { status: 404 }) : Response.json(body);
		return answer instanceof Promise ? answer.then(reply) : Promise.resolve(reply(answer));
	});
});
afterEach(() => vi.restoreAllMocks());

type Extra = { series?: PriceSeries | null | Promise<PriceSeries | null>; shareURL?: string };

const QUOTE = '/portfolio/ACME/quote';

/** What the server says of a stock that is not held. */
const flat = {
	hasPosition: false,
	positionValue: '—',
	positionGain: null,
	positionToday: null,
	shares: '',
	costBasis: '—'
};

/** An answer the test gives when it wants. */
function later<T>() {
	let give!: (value: T) => void;
	const promise = new Promise<T>((resolve) => {
		give = resolve;
	});
	return { promise, give };
}

const settle = () =>
	new Promise((done) => {
		setTimeout(done, 50);
	});

function open(over: Partial<DetailViewModel> = {}, extra: Extra = {}) {
	const build = (o: Partial<DetailViewModel>, e: Extra) => {
		const vm = detail(o);
		return { vm, isPro: vm.isPro, series: closes(), today: TODAY, shareURL: '', ...e };
	};
	const quoted = answers[QUOTE] as QuoteVM | undefined;
	if (!over.hasPosition && quoted?.shares === '20') answers[QUOTE] = { ...quoted, ...flat };
	const screen = render(QueryHarness, {
		props: { Page: DetailPage, props: build(over, extra) }
	});
	/** The same page with another load, as SvelteKit shows the next stock. */
	const show = (next: Partial<DetailViewModel>, e: Extra = {}) =>
		// `rerender` unwraps one `props`; the harness has its own.
		screen.rerender({ props: { props: build(next, e) } });
	const root = screen.container;
	const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
	const one = (selector: string) => {
		const found = all(selector);
		expect(found, selector).toHaveLength(1);
		return found[0];
	};
	/** The card, or section, under a heading. */
	const card = (title: string) => {
		const heading = all('h2').find((h) => h.textContent.trim() === title);
		return heading?.closest<HTMLElement>('section') ?? null;
	};
	const { getByRole, unmount } = screen;
	return { getByRole, unmount, show, root, all, one, card, text: () => root.innerText };
}

const count = (text: string, part: string) => text.split(part).length - 1;
const box = (el: Element | null) => el!.getBoundingClientRect();

describe('a stock that is held', () => {
	it('has its name in one h1 and its price once', async () => {
		const { one, text } = open(held);
		expect(one('h1').textContent.trim()).toBe('Acme Corp');
		await vi.waitFor(() => expect(text()).toContain('$151.00'));
		expect(count(text(), '$151.00')).toBe(1);
		expect(text()).not.toContain('$150.00');
	});

	it('has a chart as tall as the column beside it', async () => {
		const { card } = open(held);
		await vi.waitFor(() => expect(card('Your position')).not.toBeNull());
		const price = box(card('Price'));
		expect(box(card('Your position')).top).toBeCloseTo(price.top, 0);
		expect(box(card('Key figures')).bottom).toBeCloseTo(price.bottom, 0);
		expect(box(card('Your position')).left).toBeGreaterThan(price.right);
		const chart = box(card('Price')!.querySelector('[data-testid="price-plot"]'));
		// The chart fills the card down to its padding.
		expect(price.bottom - chart.bottom).toBeLessThan(28);
	});

	it('has the first side title on the line of Price, and no extra space over the second', async () => {
		const { card } = open(held);
		await vi.waitFor(() => expect(card('Your position')).not.toBeNull());
		const OTHER = 'Analysts and price targets';
		const top = (title: string) => Number.parseFloat(getComputedStyle(card(title)!).paddingTop);
		expect(top('Your position')).toBeGreaterThan(top(OTHER));
		expect(top('Key figures')).toBe(top(OTHER));
	});

	it('shows the holding: value, gain, today, shares, cost and day', async () => {
		const { card } = open(held);
		await vi.waitFor(() => expect(card('Your position')?.innerText).toContain('$3,020.00'));
		const rows = Object.fromEntries(
			[...card('Your position')!.querySelectorAll('dl > div')].map((row) => [
				row.querySelector('dt')!.textContent.trim(),
				(row.querySelector('dd') as HTMLElement).innerText.trim()
			])
		);
		expect(rows).toEqual({
			Today: '−$51.60',
			Shares: '20',
			'Buy price': '$210.00',
			'Cost basis': '$4,200.00',
			Bought: 'Oct 20, 2025'
		});
		expect(card('Your position')!.innerText).toMatch(
			/−\$1,180\.00 \(−28\.10%\)\s+since you bought/
		);
	});

	it('keeps the notes and the category, and edits them where the position is edited', async () => {
		const { card } = open(held);
		const notes = card('Your notes')!;
		expect(notes.innerText).toContain('Bought for the long run');
		expect(notes.innerText).toContain('Category: Stock');
		notes.querySelector('button')!.click();
		await vi.waitFor(() =>
			expect(asked.map((a) => a.url)).toContain('/portfolio/positions/position-1/edit')
		);
	});

	it('manages the position from a menu', async () => {
		const { getByRole } = open(held);
		await getByRole('button', { name: 'Manage position' }).click();
		const menu = getByRole('dialog', { name: 'Manage position' });
		await expect.element(menu.getByRole('button', { name: 'Edit' })).toBeVisible();
		await expect.element(menu.getByRole('button', { name: 'Price alert' })).toBeVisible();
		await menu.getByRole('button', { name: 'Sell' }).click();
		await vi.waitFor(() =>
			expect(asked.map((a) => a.url)).toContain('/portfolio/positions/position-1/sell')
		);
		expect(asked.every((a) => a.method === 'GET')).toBe(true);
	});

	it('goes back to the portfolio in the address, from the link and from an action', async () => {
		const { all, card } = open({ ...held, portfolio: 'p2' });
		const back = all('a').filter((a) => a.offsetParent && a.innerText.trim() === 'Holdings');
		expect(back.map((a) => a.getAttribute('href'))).toEqual(['/portfolio?portfolio=p2']);
		card('Your notes')!.querySelector('button')!.click();
		await vi.waitFor(() =>
			expect(asked.map((a) => a.url)).toContain('/portfolio/positions/position-1/edit?portfolio=p2')
		);
	});

	it('goes back to Holdings when the address names no portfolio', () => {
		const { all } = open(held);
		const back = all('a').filter((a) => a.offsetParent && a.innerText.trim() === 'Holdings');
		expect(back.map((a) => a.getAttribute('href'))).toEqual(['/portfolio']);
	});
});

describe('a stock that is not held', () => {
	it('offers to add it, and has About beside the chart', () => {
		const { all, card } = open();
		expect(card('Your position')).toBeNull();
		expect(card('Your notes')).toBeNull();
		const add = all('a').filter((a) => a.innerText.trim() === 'Add to holdings');
		expect(add.map((a) => a.getAttribute('href'))).toEqual(['/portfolio?add=position&symbol=ACME']);
		const [price, about] = [box(card('Price')), box(card('About Acme Corp'))];
		expect(about.left).toBeGreaterThan(price.right);
		expect(about.bottom).toBeCloseTo(price.bottom, 0);
	});

	it('watches the stock, and says so', async () => {
		answers['/portfolio/watchlist'] = { type: 'success' };
		const { getByRole } = open();
		await getByRole('button', { name: 'Watch stock' }).click();
		await expect.element(getByRole('status').getByText('Added to watchlist')).toBeVisible();
		expect(asked).toContainEqual({ method: 'POST', url: '/portfolio/watchlist?/add' });
	});
});

describe('a holding that did not load', () => {
	const unknown = { holdingUnknown: true };
	const words = 'Could not load holding.';

	it('is not taken for one you do not have', () => {
		delete answers[QUOTE];
		const { card, root, text } = open(unknown);
		expect(card('Your position')!.innerText).toContain(words);
		expect(card('Your position')!.querySelector('dl')).toBeNull();
		expect(root.innerText).not.toMatch(/Add to holdings|Manage position|Watch stock/);
		expect(text()).toContain('$150.00');
	});

	it.each([
		['held', quote()],
		['not held', quote(flat)]
	])('is loaded again with the next good quote (%s)', async (_name, answer) => {
		answers[QUOTE] = answer;
		open(unknown);
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
	});

	it('is asked for again while it stays unknown, once per quote', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
		try {
			const page = open(unknown);
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
			// The load it asked for failed too: the next one waits for the next quote.
			await page.show(unknown);
			await vi.advanceTimersByTimeAsync(5_000);
			expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
			// The same answer as before.
			await vi.advanceTimersByTimeAsync(20_500);
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(2));
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('two portfolios with the same stock', () => {
	it('asks for the quote of the one on screen, and shows no other', async () => {
		const page = open({ ...held, portfolio: 'p2' });
		await vi.waitFor(() => expect(page.text()).toContain('$151.00'));
		const quotes = () => asked.map((a) => a.url).filter((url) => url.startsWith(QUOTE));
		expect(quotes()).toEqual([`${QUOTE}?portfolio=p2`]);
		// The same figures under another portfolio are another holding.
		answers[QUOTE] = later<QuoteVM>().promise;
		await page.show({ ...held, positionID: 'position-2' });
		await settle();
		expect(page.text()).not.toContain('$151.00');
		expect(quotes().at(-1)).toBe(QUOTE);
	});

	it('does not take the poll of one for the other when neither holds the stock', async () => {
		const page = open({ portfolio: 'p2' });
		await vi.waitFor(() => expect(page.text()).toContain('$151.00'));
		answers[QUOTE] = later<QuoteVM>().promise;
		await page.show({});
		await settle();
		expect(asked.at(-1)?.url).toBe(QUOTE);
		expect(page.text()).not.toContain('$151.00');
	});

	it('drops the answer of one that comes after the other is on screen', async () => {
		const late = later<QuoteVM>();
		answers[QUOTE] = late.promise;
		const page = open({ ...held, portfolio: 'p2' });
		await settle();
		answers[QUOTE] = later<QuoteVM>().promise;
		await page.show({ ...held, positionID: 'position-2', shares: '7' });
		late.give(quote());
		await settle();
		expect(page.text()).not.toContain('$151.00');
		expect(nav.invalidateAll).not.toHaveBeenCalled();
	});

	it('keeps the portfolio when another report is chosen', () => {
		const filings = [{ value: 'q1', label: 'Q1', selected: true }];
		const visualizer = { action: '/portfolio/acme/earnings', inputSymbol: 'ACME', filings };
		const { one } = open({
			...pro,
			portfolio: 'p2',
			activeTab: 'earnings',
			earnings: { streakHeadline: '', streakTone: '', hasData: false, events: [] },
			earningsVisualizer: { ...visualizer, hasData: false }
		} as unknown as Partial<DetailViewModel>);
		const form = one('form.earnings-flow-controls') as HTMLFormElement;
		expect(new FormData(form).get('portfolio')).toBe('p2');
	});

	it('stays where it is, in its portfolio, after a valuation is saved', async () => {
		const range = { bearLow: '1', bearHigh: '2', baseLow: '3', baseHigh: '4' };
		const vm = { symbol: 'ACME', exists: true, ...range, bullLow: '5', bullHigh: '6' };
		answers['/portfolio/ACME/valuation/edit'] = {
			panel: 'form',
			vm: { ...vm, rationale: '', targetDate: '' }
		};
		const page = open({ ...pro, portfolio: 'p2' });
		await page.getByRole('button', { name: /valuation$/ }).click();
		const form = () => document.querySelector<HTMLFormElement>('#valuation-edit-panel form');
		await vi.waitFor(() => expect(form()).not.toBeNull());
		expect(form()).toHaveAttribute('action', '/portfolio/ACME/valuation/edit');
		// The same address takes the form.
		answers['/portfolio/ACME/valuation/edit'] = { redirect: '/portfolio/acme' };
		form()!.requestSubmit();
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledOnce());
		expect(nav.goto).not.toHaveBeenCalled();
	});

	it('keeps the portfolio on the ways to the page’s other tabs', () => {
		address.url = new URL('http://x/portfolio/acme?portfolio=p2');
		const { all, unmount } = open({ portfolio: 'p2' });
		const hrefs = all('a').map((a) => a.getAttribute('href')!);
		const own = hrefs.filter((href) => /^\/portfolio\/acme/i.test(href));
		expect(own.length).toBeGreaterThan(8);
		for (const href of own) expect(href).toMatch(/^[^#]*\?portfolio=p2/);
		unmount();
		const peers = [
			{ symbol: 'PEER', selected: false },
			{ symbol: 'NEXT', selected: true }
		];
		const compare = open({
			...pro,
			portfolio: 'p2',
			activeTab: 'compare',
			compare: { hasData: false, error: '', selectedPeer: '', peers, rows: [], chart: null }
		} as unknown as Partial<DetailViewModel>);
		expect(compare.one('a.stock-compare-peer:not(.stock-compare-peer-active)')).toHaveAttribute(
			'href',
			'/portfolio/acme/compare?peer=PEER&portfolio=p2'
		);
	});
});

describe('watching', () => {
	const watch = (page: ReturnType<typeof open>) =>
		page.getByRole('button', { name: 'Watch stock' }).click();

	it.each([
		['Added to watchlist', { type: 'success' }],
		['Failed to add symbol', undefined]
	])('says “%s” of the stock it was asked for only', async (words, answer) => {
		answers['/portfolio/watchlist'] = answer;
		const page = open();
		await watch(page);
		await vi.waitFor(() => expect(page.text()).toContain(words));
		await page.show({ symbol: 'OTHER' });
		expect(page.text()).not.toContain(words);
		await expect.element(page.getByRole('button', { name: 'Watch stock' })).toBeEnabled();
	});

	it('leaves the next stock alone when the answer comes late', async () => {
		const slow = later<unknown>();
		answers['/portfolio/watchlist'] = slow.promise;
		const page = open();
		await watch(page);
		await page.show({ symbol: 'OTHER' });
		slow.give({ type: 'success' });
		await settle();
		expect(page.text()).not.toContain('Added to watchlist');
		await expect.element(page.getByRole('button', { name: 'Watch stock' })).toBeEnabled();
	});
});

describe('the dialog of the holding', () => {
	const EDIT = '/portfolio/positions/position-1/edit';
	const SELL = '/portfolio/positions/position-1/sell';
	const form = (symbol: string, over = {}) => ({
		id: 'position-1',
		symbol,
		category: 'stock',
		shares: '20',
		maxShares: '20',
		buyPrice: '210',
		sellPrice: '151',
		buyDate: '2025-10-20',
		sellDate: '2026-12-30',
		notes: '',
		portfolioID: '',
		range: '1M',
		error: '',
		...over
	});
	const dialog = () => document.querySelector<HTMLElement>('#position-action-dialog dialog')!;
	const isOpen = () => (dialog() as HTMLDialogElement).open;
	const editNotes = (page: ReturnType<typeof open>) =>
		page.card('Your notes')!.querySelector('button')!.click();
	const sell = async (page: ReturnType<typeof open>) => {
		await page.getByRole('button', { name: 'Manage position' }).click();
		await page
			.getByRole('dialog', { name: 'Manage position' })
			.getByRole('button', { name: 'Sell' })
			.click();
	};
	const close = async () => {
		dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
		await vi.waitFor(() => expect(isOpen()).toBe(false));
	};
	/** The edit form was open and is closed again. */
	async function edited() {
		answers[EDIT] = { panel: 'edit', form: form('ACME') };
		const page = open(held);
		editNotes(page);
		await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
		await close();
		return page;
	}

	it('is empty while the next form is on the way', async () => {
		const page = await edited();
		const slow = later<unknown>();
		answers[SELL] = slow.promise;
		await sell(page);
		await vi.waitFor(() => expect(isOpen()).toBe(true));
		expect(dialog().querySelector('form')).toBeNull();
		slow.give({ panel: 'sell', form: form('ACME') });
		await vi.waitFor(() => expect(dialog().innerText).toContain('Sell ACME'));
	});

	it('shows an error, not the form of the one before, when the answer fails', async () => {
		const page = await edited();
		await sell(page);
		await vi.waitFor(() =>
			expect(dialog().innerText).toContain("Couldn't load the form. Try again.")
		);
		expect(dialog().querySelector('form')).toBeNull();
	});

	it('drops an answer to an earlier request', async () => {
		const slow = later<unknown>();
		answers[EDIT] = slow.promise;
		answers[SELL] = { panel: 'sell', form: form('ACME') };
		const page = open(held);
		editNotes(page);
		await close();
		await sell(page);
		await vi.waitFor(() => expect(dialog().innerText).toContain('Sell ACME'));
		slow.give({ panel: 'edit', form: form('ACME') });
		await settle();
		expect(dialog().innerText).toContain('Sell ACME');
	});

	it('shows nothing of the holding before', async () => {
		const page = await edited();
		answers['/portfolio/positions/position-2/edit'] = later<unknown>().promise;
		await page.show({ ...held, symbol: 'OTHER', positionID: 'position-2' });
		editNotes(page);
		await vi.waitFor(() => expect(isOpen()).toBe(true));
		expect(dialog().querySelector('form')).toBeNull();
	});

	it('closes the form of the holding in another portfolio', async () => {
		answers[EDIT] = { panel: 'edit', form: form('ACME') };
		const page = open(held);
		editNotes(page);
		await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
		expect(isOpen()).toBe(true);
		await page.show({ ...held, positionID: 'position-2', portfolio: 'p2' });
		await vi.waitFor(() => expect(isOpen()).toBe(false));
		expect(dialog().querySelector('form')).toBeNull();
	});

	it('opens the forms of the holding in the portfolio on screen', async () => {
		const forms = () => asked.map((a) => a.url).filter((url) => url.includes('/positions/'));
		const page = open({ ...held, positionID: 'position-2', portfolio: 'p2' });
		await sell(page);
		await vi.waitFor(() =>
			expect(forms()).toEqual(['/portfolio/positions/position-2/sell?portfolio=p2'])
		);
		await close();
		await page.show(held);
		editNotes(page);
		await vi.waitFor(() => expect(forms().at(-1)).toBe(EDIT));
	});

	it('keeps the form on screen when the one asked for before fails', async () => {
		const slow = later<unknown>();
		answers[EDIT] = slow.promise;
		const page = open(held);
		editNotes(page);
		await vi.waitFor(() => expect(isOpen()).toBe(true));
		await close();
		answers[SELL] = { panel: 'sell', form: form('ACME') };
		await sell(page);
		await vi.waitFor(() => expect(dialog().innerText).toContain('Sell ACME'));
		slow.give(undefined);
		await settle();
		expect(dialog().innerText).toContain('Sell ACME');
	});

	describe('left while it is being saved', () => {
		const PUT = '/portfolio/positions/position-1';
		const failed = 'Failed to update position. Check your connection and try again.';
		const alerts = () =>
			[...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent.trim());
		/** The edit form is sent and closed, and its answer is still to come. */
		async function left() {
			answers[EDIT] = { panel: 'edit', form: form('ACME') };
			const page = open(held);
			editNotes(page);
			await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
			const slow = later<unknown>();
			answers[PUT] = slow.promise;
			dialog().querySelector('form')!.requestSubmit();
			dialog().querySelector('form')!.requestSubmit();
			await settle();
			expect(alerts()).toEqual([]);
			expect(asked.filter((a) => a.method === 'PUT')).toHaveLength(1);
			await close();
			return { page, slow };
		}
		/** The sell form on top of that, with something typed. */
		async function selling(page: ReturnType<typeof open>) {
			answers[SELL] = { panel: 'sell', form: form('ACME') };
			await sell(page);
			await vi.waitFor(() => expect(dialog().innerText).toContain('Sell ACME'));
			const shares = dialog().querySelector<HTMLInputElement>('input[name="shares"]')!;
			shares.value = '7';
			return () => isOpen() && shares.isConnected && shares.value === '7';
		}

		it.each([
			['no form', undefined, failed],
			[
				'a reason',
				{ panel: 'edit', form: form('ACME', { error: 'Failed to update position (HTTP 500).' }) },
				'Failed to update position (HTTP 500).'
			]
		])('tells of a failure once (%s)', async (_name, answer, sentence) => {
			const { page, slow } = await left();
			slow.give(answer);
			await vi.waitFor(() => expect(isOpen()).toBe(true));
			expect(alerts()).toEqual([sentence]);
			expect(dialog().querySelector('form')).toBeNull();
			await close();
			await selling(page);
			expect(alerts()).toEqual([]);
			await close();
			await settle();
			expect(isOpen()).toBe(false);
		});

		it('tells of it after the next form, which stays as it is', async () => {
			const { page, slow } = await left();
			const untouched = await selling(page);
			slow.give(undefined);
			await settle();
			expect(untouched()).toBe(true);
			expect(alerts()).toEqual([]);
			dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
			await vi.waitFor(() => expect(alerts()).toEqual([failed]));
			expect(isOpen()).toBe(true);
		});

		it('tells of it before the page is left by the next form', async () => {
			const { page, slow } = await left();
			await selling(page);
			slow.give(undefined);
			await settle();
			answers[SELL] = { redirect: '/portfolio' };
			dialog().querySelector('form')!.requestSubmit();
			await vi.waitFor(() => expect(alerts()).toEqual([failed]));
			expect(nav.goto).not.toHaveBeenCalled();
			expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
		});

		// The holding is gone with that load, and what failed is still to be read.
		it.each(['before', 'after'])(
			'tells of it when the next form sells it all (failed %s the load)',
			async (when) => {
				const { page, slow } = await left();
				await selling(page);
				if (when === 'before') slow.give(undefined);
				await settle();
				const load = async () => {
					await settle();
					await page.show({ ...flat, positionID: '' });
				};
				nav.invalidateAll.mockImplementationOnce(load);
				nav.goto.mockImplementationOnce(load);
				answers[SELL] = { redirect: '/portfolio' };
				dialog().querySelector('form')!.requestSubmit();
				await vi.waitFor(() => expect(page.root.textContent).not.toContain('Manage position'));
				slow.give(undefined);
				await vi.waitFor(() => expect(alerts()).toEqual([failed]));
				await settle();
				expect(alerts()).toEqual([failed]);
				expect(isOpen()).toBe(true);
				await close();
				await settle();
				expect(isOpen()).toBe(false);
			}
		);

		it('says nothing of it on another stock', async () => {
			const { page, slow } = await left();
			await page.show({ ...held, symbol: 'OTHER', positionID: 'position-2' });
			slow.give(undefined);
			await settle();
			expect(isOpen()).toBe(false);
			expect(alerts()).toEqual([]);
		});

		it('loads the page again when it was saved', async () => {
			const { slow } = await left();
			slow.give({ redirect: '/portfolio' });
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
			await settle();
			expect(isOpen()).toBe(false);
			expect(nav.goto).not.toHaveBeenCalled();
			// That it was saved is an answer: the site is there.
			expect(asked.map((one) => one.url)).not.toContain('/robots.txt');
			expect(alerts()).toEqual([]);
		});

		// The load can take the holding, and its dialog, off the page.
		it('loads it again only after the next form', async () => {
			const { page, slow } = await left();
			const untouched = await selling(page);
			slow.give({ redirect: '/portfolio' });
			await settle();
			expect(untouched()).toBe(true);
			expect(nav.invalidateAll).not.toHaveBeenCalled();
			await close();
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
			expect(nav.goto).not.toHaveBeenCalled();
		});

		// Two loads at once: the second would stop the way to Holdings.
		it('leaves the load to the next form when that was saved too', async () => {
			const { page, slow } = await left();
			await selling(page);
			slow.give({ redirect: '/portfolio' });
			await settle();
			answers[SELL] = { redirect: '/portfolio' };
			dialog().querySelector('form')!.requestSubmit();
			await vi.waitFor(() => expect(nav.goto).toHaveBeenCalledTimes(1));
			await settle();
			expect(nav.invalidateAll).not.toHaveBeenCalled();
		});
	});

	/** A sale that was sent, and its answer. */
	async function sold(answer: () => unknown) {
		answers[SELL] = { panel: 'sell', form: form('ACME') };
		const page = open(held);
		await sell(page);
		await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
		answers[SELL] = answer();
		dialog().querySelector('form')!.requestSubmit();
		return page;
	}

	describe('whether a change was saved is not known', () => {
		const SITE = '/robots.txt';
		const probes = () => asked.filter((a) => a.url === SITE);
		beforeEach(() => {
			answers[SITE] = {};
		});
		const maybe =
			'No answer from Norviq. This may have been saved: check your holdings before you try again.';
		const alert = () => dialog().querySelector('[role="alert"]')?.textContent.trim();
		const offline = () => Promise.reject(new TypeError('offline'));

		it.each([
			['the page gets no answer', offline],
			['its server gets none', () => ({ panel: 'sell', form: form('ACME', { error: maybe }) })]
		])('loads the page once the dialog is closed (%s)', async (_how, answer) => {
			await sold(answer);
			await vi.waitFor(() => expect(alert()).toBe(maybe));
			await settle();
			expect(nav.invalidateAll).not.toHaveBeenCalled();
			await close();
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
			await settle();
			expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
		});

		it('tells of a form that was left first, and loads the page after that', async () => {
			const slow = later<unknown>();
			await sold(() => slow.promise);
			await close();
			slow.give({ panel: 'sell', form: form('ACME', { error: maybe }) });
			await vi.waitFor(() => expect(alert()).toBe(maybe));
			expect(nav.invalidateAll).not.toHaveBeenCalled();
			await close();
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
			await settle();
			expect(isOpen()).toBe(false);
		});

		it.each([
			['it was refused', () => undefined],
			['a reason came', () => ({ panel: 'sell', form: form('ACME', { error: 'No.' }) })]
		])('does not load it when %s', async (_how, answer) => {
			await sold(answer);
			await vi.waitFor(() => expect(alert()).toBeTruthy());
			await close();
			await settle();
			expect(nav.invalidateAll).not.toHaveBeenCalled();
			expect(probes()).toEqual([]);
		});

		// That load would fail, and take the page with it.
		it.each([
			['does not answer', offline],
			['answers with an error', () => undefined]
		])('keeps the page while the site %s', async (_how, site) => {
			await sold(offline);
			await vi.waitFor(() => expect(alert()).toBe(maybe));
			const answer = site();
			// It is only asked for once the dialog is closed.
			void answer?.catch(() => {});
			answers[SITE] = answer;
			expect(probes()).toEqual([]);
			await close();
			await vi.waitFor(() => expect(probes()).toEqual([{ method: 'HEAD', url: SITE }]));
			await settle();
			expect(nav.invalidateAll).not.toHaveBeenCalled();
		});

		// The site answers late: what the person did by then comes first.
		async function asking() {
			const slow = later<unknown>();
			const page = await sold(offline);
			await vi.waitFor(() => expect(alert()).toBe(maybe));
			answers[SITE] = slow.promise;
			await close();
			await vi.waitFor(() => expect(probes()).toHaveLength(1));
			return { page, slow };
		}

		it('waits for the next form, and then asks again', async () => {
			const { page, slow } = await asking();
			answers[EDIT] = { panel: 'edit', form: form('ACME') };
			editNotes(page);
			await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
			slow.give({});
			await settle();
			expect(nav.invalidateAll).not.toHaveBeenCalled();
			answers[SITE] = {};
			await close();
			await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
			expect(probes()).toHaveLength(2);
		});

		// A load would stop the way there.
		it('does not stop the way to another page', async () => {
			const { slow } = await asking();
			for (const [leave] of nav.beforeNavigate.mock.calls) leave();
			slow.give({});
			await settle();
			expect(nav.invalidateAll).not.toHaveBeenCalled();
		});
	});

	it('warns in Portuguese of a sale without an answer', async () => {
		app.locale = 'pt-PT';
		answers[SELL] = { panel: 'sell', form: form('ACME') };
		const page = open(held);
		await page.getByRole('button', { name: 'Gerir posição' }).click();
		await page
			.getByRole('dialog', { name: 'Gerir posição' })
			.getByRole('button', { name: 'Vender' })
			.click();
		await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
		answers[SELL] = Promise.reject(new TypeError('offline'));
		dialog().querySelector('form')!.requestSubmit();
		await vi.waitFor(() =>
			expect(dialog().querySelector('[role="alert"]')?.textContent.trim()).toBe(
				'O Norviq não respondeu. Isto pode ter ficado guardado: verifique as suas posições antes de tentar novamente.'
			)
		);
	});

	it('waits no longer than the form of a valuation: to open one, and to save it', async () => {
		const given: AbortController[] = [];
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
			given.push(new AbortController());
			return given.at(-1)!.signal;
		});
		answers[EDIT] = { panel: 'edit', form: form('ACME') };
		const page = open(held);
		editNotes(page);
		await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
		expect(timeout.mock.calls).toEqual([[30_000]]);

		// The change gets no answer until its time is up.
		vi.mocked(window.fetch).mockImplementationOnce(
			(_url, init) =>
				new Promise((_resolve, reject) => {
					const { signal } = init!;
					signal!.addEventListener('abort', () => reject(signal!.reason as Error));
				})
		);
		const notes = dialog().querySelector('textarea')!;
		notes.value = 'typed';
		dialog().querySelector('form')!.requestSubmit();
		expect(timeout.mock.calls).toEqual([[30_000], [30_000]]);
		given[1].abort(new DOMException('', 'TimeoutError'));
		await vi.waitFor(() =>
			expect(dialog().querySelector('[role="alert"]')?.textContent.trim()).toBe(
				'No answer from Norviq. This may have been saved: check your holdings before you try again.'
			)
		);
		expect(notes.isConnected && notes.value).toBe('typed');
	});

	it('says that a save failed, keeps what was typed and can try again', async () => {
		answers[EDIT] = { panel: 'edit', form: form('ACME') };
		const page = open(held);
		editNotes(page);
		await vi.waitFor(() => expect(dialog().querySelector('form')).not.toBeNull());
		const notes = dialog().querySelector('textarea')!;
		notes.value = 'typed';
		const save = () => dialog().querySelector('form')!.requestSubmit();
		save();
		await vi.waitFor(() =>
			expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
				'Failed to update position. Check your connection and try again.'
			)
		);
		expect(notes.isConnected && notes.value).toBe('typed');
		answers['/portfolio/positions/position-1'] = { redirect: '/portfolio' };
		save();
		await vi.waitFor(() => expect(nav.goto).toHaveBeenCalledTimes(1));
	});

	it.each([
		['a form', { panel: 'edit', form: form('ACME') }],
		['a redirect', { redirect: '/portfolio' }]
	])('drops %s that comes when another holding is on screen', async (_name, answer) => {
		const slow = later<unknown>();
		answers[EDIT] = slow.promise;
		const page = open(held);
		editNotes(page);
		await page.show({ ...held, symbol: 'OTHER', positionID: 'position-2' });
		slow.give(answer);
		await settle();
		expect(dialog().querySelector('form')).toBeNull();
		expect(nav.goto).not.toHaveBeenCalled();
	});
});

describe('the header', () => {
	it('has no day change until the quote is there', async () => {
		delete answers['/portfolio/ACME/quote'];
		const { one, text } = open(held);
		await vi.waitFor(() => expect(asked.some((a) => a.url.endsWith('/quote'))).toBe(true));
		expect(one('[data-testid="day-change"]').innerText).toMatch(/^—/);
		expect(one('[data-testid="day-change"]').innerText).not.toContain('vs previous close');
		expect(text()).not.toMatch(/\D0\.00%/);
		expect(text()).toContain('$150.00');
	});

	it('keeps the last good price and change when a refresh has no quote', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
		try {
			const { one, text } = open(held);
			await vi.waitFor(() => expect(text()).toContain('$151.00'));
			answers['/portfolio/ACME/quote'] = quote({
				currentPrice: '—',
				price: null,
				dayChange: null,
				positionValue: '—',
				positionGain: null,
				positionToday: null
			});
			const before = asked.length;
			await vi.advanceTimersByTimeAsync(20_500);
			expect(asked.length).toBeGreaterThan(before);
			expect(text()).toContain('$151.00');
			expect(text()).toContain('$3,020.00');
			expect(one('[data-testid="day-change"]').innerText).toContain('−$2.58 (−1.68%)');
		} finally {
			vi.useRealTimers();
		}
	});

	it('never shows the quote of another stock', async () => {
		answers['/portfolio/ACME/quote'] = quote({ symbol: 'OTHER', currentPrice: '$9.99' });
		const { text } = open(held);
		await vi.waitFor(() => expect(asked.some((a) => a.url.endsWith('/quote'))).toBe(true));
		await new Promise((done) => {
			setTimeout(done, 50);
		});
		expect(text()).not.toContain('$9.99');
	});

	it.each([
		['flat', '0.00%', ''],
		['up', '+1.00%', '--color-gain'],
		['down', '−1.00%', '--color-loss']
	] as const)('shows a day that went %s in sign and colour', async (direction, text, token) => {
		answers['/portfolio/ACME/quote'] = quote({ dayChange: { text, direction } });
		const { one } = open();
		await vi.waitFor(() => expect(one('[data-testid="day-change"]').innerText).toContain(text));
		const colour = (value: string) => {
			const probe = document.createElement('span');
			probe.style.color = value;
			document.body.appendChild(probe);
			const computed = getComputedStyle(probe).color;
			probe.remove();
			return computed;
		};
		const change = one('[data-testid="day-change"] [data-direction]');
		const shown = getComputedStyle(change).color;
		for (const name of ['--color-gain', '--color-loss'])
			expect(shown === colour(`var(${name})`), name).toBe(name === token);
	});

	it('has the year from the closes once, with today on it', async () => {
		const { one, text, all } = open();
		await vi.waitFor(() => expect(text()).toContain('52-week range, from daily closes'));
		expect(all('[data-testid="year-range"]')).toHaveLength(1);
		const range = one('[data-testid="year-range"]');
		expect(range.innerText).toContain('$148.00');
		const mark = one('[data-testid="year-range-now"]');
		expect(Number.parseFloat(mark.style.left)).toBeLessThan(3);
	});

	it('has no range without a series, or the provider’s two numbers for Pro', async () => {
		const free = open({}, { series: null });
		expect(free.text()).not.toContain('52-week');
		free.unmount();
		const { one } = open(pro, { series: Promise.resolve(null) });
		await vi.waitFor(() =>
			expect(one('[data-testid="year-range"]').innerText).toContain('$310.00')
		);
		expect(one('[data-testid="year-range"]').innerText).not.toContain('daily closes');
	});

	it('marks no price on a range in another currency', async () => {
		const { all, text } = open(
			{ symbol: 'ACME.AS', currentPrice: '150.00 —' },
			{ series: { ...closes(), currency: 'EUR' } }
		);
		await vi.waitFor(() => expect(text()).toContain('52-week range'));
		expect(all('[data-testid="year-range-now"]')).toHaveLength(0);
	});

	it('falls back to the initial when the logo does not load', async () => {
		const { one, all } = open({ logo: 'https://localhost:1/none.png' });
		await vi.waitFor(() => expect(all('[data-testid="logo"] img')).toHaveLength(0));
		expect(one('[data-testid="logo"]').textContent.trim()).toBe('A');
	});

	// The width of the card in the app at that window width: the sidebar is there from 1024.
	// The name has the least room just over the widths where the layout changes.
	it.each([
		[640, 593, 'en'],
		[640, 593, 'pt-PT'],
		[660, 613, 'pt-PT'],
		[1210, 932, 'en'],
		[1210, 932, 'pt-PT'],
		[1240, 940, 'pt-PT'],
		[768, 721, 'en'],
		[768, 721, 'pt-PT'],
		[1024, 713, 'en'],
		[1024, 713, 'pt-PT'],
		[1280, 969, 'en'],
		[1280, 969, 'pt-PT']
	] as const)('breaks no word of the name at %i px (card %i, %s)', async (width, card, locale) => {
		await browser.viewport(width, 900);
		app.locale = locale;
		answers['/portfolio/ACME/quote'] = quote({
			currentPrice: '$1,234.56',
			dayChange: { text: '−$112.58 (−11.68%)', direction: 'down' }
		});
		const { root, one, text } = open({
			...held,
			companyName: 'Taiwan Semiconductor Manufacturing Co Ltd'
		});
		root.style.width = `${card}px`;
		await vi.waitFor(() => expect(text()).toContain('−$112.58'));
		const node = one('h1').firstChild!;
		for (const word of node.textContent!.matchAll(/\S+/g)) {
			const range = document.createRange();
			range.setStart(node, word.index);
			range.setEnd(node, word.index + word[0].length);
			expect(range.getClientRects(), word[0]).toHaveLength(1);
		}
		const header = one('header');
		expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth);
	});

	it('shows the fresh page load, not a quote from the last visit', async () => {
		const page = open(held);
		await vi.waitFor(() => expect(page.text()).toContain('$151.00'));
		answers['/portfolio/OTHER/quote'] = quote({ symbol: 'OTHER', ...flat, currentPrice: '$9.99' });
		await page.show({ symbol: 'OTHER' });
		await vi.waitFor(() => expect(page.text()).toContain('$9.99'));
		const slow = later<QuoteVM>();
		answers['/portfolio/ACME/quote'] = slow.promise;
		await page.show({ ...held, currentPrice: '$160.00', price: 160 });
		await settle();
		expect(page.text()).toContain('$160.00');
		expect(page.text()).not.toContain('$151.00');
	});

	it('nor one from before a stock that had no quote', async () => {
		const page = open(held);
		await vi.waitFor(() => expect(page.text()).toContain('$151.00'));
		await page.show({ symbol: 'OTHER' });
		await settle();
		delete answers['/portfolio/ACME/quote'];
		await page.show({ ...held, currentPrice: '$160.00', price: 160 });
		await settle();
		expect(page.text()).toContain('$160.00');
		expect(page.text()).not.toContain('$151.00');
	});

	it('loads the page again when the holding changed elsewhere, and mixes nothing', async () => {
		answers['/portfolio/ACME/quote'] = quote({
			shares: '30',
			positionValue: '$4,530.00',
			costBasis: '$6,300.00'
		});
		const { card, text } = open(held);
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
		expect(text()).not.toContain('$4,530.00');
		expect(card('Your position')!.innerText).toContain('$3,000.00');
		await settle();
		expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
	});

	it.each([
		['bought', {}, quote({ shares: '5' })],
		['sold', held, quote(flat)],
		['given another buy price', held, quote({ costBasis: '$4,000.00' })]
	])('loads the page again when it was %s elsewhere', async (_name, over, answer) => {
		answers[QUOTE] = answer;
		open(over);
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
	});

	it('does not ask for the page again while nothing changed', async () => {
		const page = open(held);
		await vi.waitFor(() => expect(page.text()).toContain('$151.00'));
		await page.show(held);
		await settle();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
	});

	it('stands over every tab', () => {
		const { one } = open({ activeTab: 'news' }, { series: null });
		expect(one('h1').textContent.trim()).toBe('Acme Corp');
	});
});

describe('the terminal scenario', () => {
	it('shows the saved scenario, and is not there when the request fails', async () => {
		const position = {
			terminalSharePrice: 260,
			sharesNeeded: 384.62,
			progress: 0.052,
			sharesStillNeeded: 364.62,
			gapValueAtTerminal: 94_800
		};
		answers['/api/v1/terminal-positions'] = { currency: 'USD', positions: [position] };
		const saved = open(held);
		await vi.waitFor(() => {
			const text = saved.card('Terminal scenario')!.innerText;
			for (const part of ['$260', '384.62', '5.2%', 'Open terminal sizing'])
				expect(text).toContain(part);
		});
		saved.unmount();

		delete answers['/api/v1/terminal-positions'];
		const failed = open(held);
		await vi.waitFor(() => expect(failed.card('Terminal scenario')).toBeNull());
	});
});

describe('the chart', () => {
	it('says when there is no history, without a range or a canvas', () => {
		const { text, all, card } = open({}, { series: null });
		expect(text()).toContain('No price history for ACME yet.');
		expect(card('Price')!.querySelector('nav, canvas')).toBeNull();
		expect(all('canvas')).toHaveLength(0);
	});

	it('keeps its place while the closes are on the way', async () => {
		let send: (s: PriceSeries | null) => void = () => undefined;
		const series = new Promise<PriceSeries | null>((done) => {
			send = done;
		});
		const { card, text } = open(held, { series });
		const before = box(card('Price')).height;
		expect(text()).not.toContain('No price history');
		send(closes());
		await vi.waitFor(() => expect(card('Price')!.querySelector('nav')).not.toBeNull());
		expect(box(card('Price')).height).toBeCloseTo(before, 0);
	});

	it('keeps the closes of the stock on screen when those of the last one come later', async () => {
		const [first, second] = [later<PriceSeries | null>(), later<PriceSeries | null>()];
		const page = open(held, { series: first.promise });
		await page.show({ symbol: 'OTHER' }, { series: second.promise });
		second.give(closes());
		await vi.waitFor(() => expect(page.card('Price')!.querySelector('canvas')).not.toBeNull());
		first.give(null);
		await settle();
		expect(page.card('Price')!.querySelector('canvas')).not.toBeNull();
		expect(page.one('[data-testid="year-range"]').innerText).toContain('from daily closes');
	});

	it('draws the range in the address and names the change it measures', async () => {
		const { card, one } = open();
		const change = () => one('[data-testid="range-change"]').innerText;
		// 100 to 148 over the five years, down from near 290 over the last one.
		await vi.waitFor(() => expect(change()).toMatch(/\+48\.0%\s+over 5 years, daily closes/));
		const links = [...card('Price')!.querySelectorAll('nav a')];
		expect(links.map((a) => a.textContent)).toEqual(['1M', '3M', 'YTD', '1Y', '5Y']);
		expect(card('Price')!.querySelector('[aria-current]')!.textContent).toBe('5Y');
		expect(links[3].getAttribute('href')).toBe('/portfolio/acme?range=1Y');
		address.url = new URL('http://x/portfolio/acme?range=1Y');
		await vi.waitFor(() => expect(change()).toMatch(/−\d\d\.\d%\s+over 1 year, daily closes/));
		expect(card('Price')!.querySelector('[aria-current]')!.textContent).toBe('1Y');
	});

	it('offers only the ranges the closes cover', async () => {
		const { card } = open({}, { series: closes('2026-09-01') });
		await vi.waitFor(() => expect(card('Price')!.querySelector('nav')).not.toBeNull());
		const links = [...card('Price')!.querySelectorAll('nav a')];
		expect(links.map((a) => a.textContent)).toEqual(['1M', '3M']);
	});
});

describe('analysts, targets and value', () => {
	it('locks them on the free plan, with no value in the page', () => {
		const { card, root } = open({ ...pro, isPro: false });
		const links = [...card('Analysts and price targets')!.querySelectorAll('a')].filter(
			(a) => a.textContent.trim() === 'See plans'
		);
		expect(links.map((a) => a.getAttribute('href'))).toEqual(['/settings/subscription']);
		for (const value of ['$100.00', '$200.00', '$300.00', '$180.00', '48 of 57'])
			expect(root.innerHTML).not.toContain(value);
		expect(card('Targets and value')).toBeNull();
	});

	it('marks today’s price on the scale of the targets, in proportion', () => {
		answers = {};
		const { one, all, card } = open(pro);
		const at = (el: HTMLElement) => Number.parseFloat(el.style.left);
		expect(at(one('[data-testid="scale-now"]'))).toBeCloseTo(25);
		expect(all('[data-testid="scale-target"]').map(at)).toEqual([0, 50, 100]);
		expect(card('Targets and value')!.innerText).toContain('$100.00, −33.3% from now');
		expect(card('Targets and value')!.innerText).toContain('$180.00 - $220.00');
		expect(card('Targets and value')!.innerText).toContain('Margins hold');
	});

	it('says when there is no target, without a scale', () => {
		const { card, all } = open({ ...pro, targets: [] });
		expect(card('Targets and value')!.innerText).toContain('No price targets for ACME yet.');
		expect(all('[data-testid="scale-now"], [data-testid="scale-target"]')).toHaveLength(0);
	});

	it('counts the ratings, and tells none from a failure', () => {
		const first = open(pro);
		expect(first.card('Analysts')!.innerText).toMatch(
			/Buy\s+48 of 57\s+Hold\s+8 of 57\s+Sell\s+1 of 57/
		);
		first.unmount();
		const none = { ...pro.consensus!, hasData: false };
		const second = open({ ...pro, consensus: none });
		expect(second.card('Analysts')!.innerText).toContain('No analyst ratings for ACME.');
		second.unmount();
		const error = 'Could not load analyst consensus.';
		const third = open({ ...pro, consensus: { ...none, error } });
		expect(third.card('Analysts')!.innerText).toContain(error);
	});

	it('opens the valuation form for Pro, and keeps the way to the sentiment feed', async () => {
		const { getByRole, card } = open(pro);
		await getByRole('button', { name: 'Edit valuation' }).click();
		await vi.waitFor(() =>
			expect(asked.map((a) => a.url)).toContain('/portfolio/ACME/valuation/edit')
		);
		expect(
			card('Analysts')!.querySelector('a[href="/portfolio/ACME/news#sentiment"]')
		).not.toBeNull();
	});

	it('locks and sells nothing while the plan is unknown', () => {
		const { text, card } = open({ billingUnknown: true });
		expect(text()).not.toContain('See plans');
		expect(card('Key figures')!.innerText).not.toContain('Pro');
		expect(card('Analysts')).not.toBeNull();
	});
});

describe('the actions of a section', () => {
	/** What the head of a panel may say about everything in it. */
	const shared = [
		'font-weight: 600; color: var(--color-tint);',
		'font-weight: 400; color: var(--muted-foreground);'
	];
	const colour = (token: string) => {
		const probe = document.createElement('span');
		probe.style.color = `var(${token})`;
		document.body.appendChild(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	};

	it.each(shared)('are ink and a link is gold, whatever the head says: %s', async (rule) => {
		const style = document.createElement('style');
		style.textContent = `.nq-panel-trailing { ${rule} }`;
		document.head.appendChild(style);
		try {
			const { root, card } = open({ ...held, ...pro });
			const edit = card('Your notes')!.querySelector('button')!;
			const valuation = [...root.querySelectorAll('button')].find(
				(button) => button.textContent === 'Edit valuation'
			)!;
			for (const button of [edit, valuation]) {
				expect(getComputedStyle(button).color).toBe(colour('--foreground'));
				expect(getComputedStyle(button).fontWeight).toBe('600');
				expect(getComputedStyle(button).textDecorationLine).toBe('none');
				await userEvent.hover(button);
				expect(getComputedStyle(button).textDecorationLine).toBe('underline');
				await userEvent.unhover(button);
			}
			const links = root.querySelectorAll('a.link-tint');
			expect(links.length).toBeGreaterThan(0);
			for (const link of links) expect(getComputedStyle(link).color).toBe(colour('--color-tint'));
		} finally {
			style.remove();
		}
	});
});

describe('technicals and trading pressure', () => {
	const pressure = {
		symbol: 'ACME',
		asOf: '2026-12-30T10:00:00Z',
		temperature: 47.6,
		label: 'balanced',
		volume: { today: 1e6, average30d: 2e6, relative: 0.5, changePct: -1.2 },
		history: []
	};

	it('are not there without data', async () => {
		const { card } = open(held);
		await vi.waitFor(() => expect(asked.some((a) => a.url.includes('/pressure/'))).toBe(true));
		await new Promise((done) => {
			setTimeout(done, 50);
		});
		expect(card('Technicals')).toBeNull();
		expect(card('Trading pressure')).toBeNull();
	});

	it('has the pressure card in the page’s language, without gold', async () => {
		app.locale = 'pt-PT';
		answers['/api/v1/market/pressure/ACME'] = {
			...pressure,
			volume: { ...pressure.volume, today: 1.9e8, relative: 2.4 },
			history: [
				{ date: '2026-12-28', relativeVolume: 1 },
				{ date: '2026-12-29T00:00:00Z', relativeVolume: 2.4 }
			],
			insider: {
				windowDays: 90,
				buyCount: 1,
				sellCount: 2,
				netShares: -5e4,
				notable: [
					{ name: 'A. Person', side: 'sell', shares: 5e4, date: '2026-12-01' },
					{ name: 'B. Person', side: 'buy', shares: 5e4, date: 'soon' }
				]
			}
		};
		const { card } = open(held);
		await vi.waitFor(() => expect(card('Pressão de negociação')).not.toBeNull());
		const root = card('Pressão de negociação')!;
		const names = [...root.querySelectorAll('[role="img"]')].map((e) =>
			e.getAttribute('aria-label')
		);
		expect(names[0]).toBe('Temperatura da pressão 48 de 100, equilibrada');
		expect(root.innerText.match(/equilibrada/gi)).toHaveLength(1);
		expect(root.innerText).toContain('1 compra, 2 vendas');
		expect(root.innerText).toContain('190,0\u00a0M / 2,0\u00a0M');
		expect(root.innerText).toContain('venda líquida 50,0\u00a0mil');
		expect(root.innerText).not.toMatch(/\d\.\d/);
		expect(root.innerText).toContain('1 dez 2026');
		expect(root.innerText).toContain('soon');
		expect(root.innerHTML).not.toContain('2026-12-');
		const bars = [...root.querySelectorAll<HTMLElement>('.pressure-bar')];
		expect(bars[1].title).toBe('29 dez 2026: 2,40× a média');
		const probe = document.createElement('i');
		probe.style.color = 'var(--color-tint)';
		root.appendChild(probe);
		const gold = getComputedStyle(probe).color;
		probe.remove();
		expect(getComputedStyle(bars[1]).backgroundColor).not.toBe(gold);
		expect(getComputedStyle(bars[1]).backgroundColor).not.toBe(
			getComputedStyle(bars[0]).backgroundColor
		);
		const relative = [...root.querySelectorAll('p')].find((p) => p.innerText.trim() === '2,40×')!;
		expect(getComputedStyle(relative).color).not.toBe(gold);
	});

	it('counts one trade as one', async () => {
		answers['/api/v1/market/pressure/ACME'] = {
			...pressure,
			insider: { windowDays: 90, buyCount: 2, sellCount: 1, netShares: 5e4, notable: [] }
		};
		const { card } = open(held);
		await vi.waitFor(() => expect(card('Trading pressure')?.innerText).toContain('2 buys, 1 sell'));
		expect(card('Trading pressure')!.innerText).not.toContain('1 sells');
		expect(card('Trading pressure')!.innerText).toMatch(/0\.50×[^]*1\.0M \/ 2\.0M[^]*50\.0K/);
	});

	it('are cards when their requests answer, and leave the year to the header', async () => {
		answers['/api/v1/market/pressure/ACME'] = pressure;
		const { card, text } = open({ ...held, ...pro });
		await vi.waitFor(() => expect(card('Trading pressure')).not.toBeNull());
		expect(card('Technicals')!.innerText).toContain('31');
		expect(text()).not.toContain('$311.00');
	});
});

describe('the words that are gone', () => {
	it.each([
		['held', held],
		['Pro', { ...held, ...pro }],
		['not held', {}]
	])('are not on the page (%s)', async (_name, over) => {
		const { root, text } = open(over);
		await vi.waitFor(() => expect(text()).toContain('$151.00'));
		for (const word of ['AI drift', 'Thesis confidence', 'card-hover', 'spring-pop', 'Pending'])
			expect(root.innerHTML).not.toContain(word);
	});
});

describe('on a phone', () => {
	beforeEach(() => browser.viewport(390, 844));

	it.each([
		['en', held],
		['pt-PT', held],
		['pt-PT', {}],
		['pt-PT', { ...held, ...pro }]
	] as const)('fits the screen (%s)', async (locale, over) => {
		app.locale = locale;
		const { text } = open(over, { shareURL: 'https://site.example/s/ACME' });
		await vi.waitFor(() => expect(text()).toContain('$151.00'));
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
	});

	it.each([
		['with', true],
		['without', false]
	])('ends with the company, else keeps its order (%s a profile)', (_name, hasProfile) => {
		const { all } = open({ hasProfile });
		const titles = all('.stock-overview h2')
			.toSorted((a, b) => box(a).top - box(b).top)
			.map((h) => h.textContent.trim());
		expect(titles.slice(0, 3)).toEqual(['Price', 'Key figures', 'Analysts and price targets']);
		expect(titles.at(-1) === 'About Acme Corp').toBe(hasProfile);
	});

	it('scrolls the tabs inside their row, with the active one in view', async () => {
		const { one } = open({ activeTab: 'news' }, { series: null });
		const row = one('nav[aria-label="ACME sections"]');
		expect(row.scrollWidth).toBeGreaterThan(row.clientWidth);
		const active = row.querySelector<HTMLElement>('[aria-current="page"]')!;
		expect(active.innerText.trim()).toBe('News');
		await vi.waitFor(() => {
			expect(box(active).left).toBeGreaterThanOrEqual(box(row).left);
			expect(box(active).right).toBeLessThanOrEqual(box(row).right);
		});
		expect(Number.parseFloat(getComputedStyle(active).fontSize)).toBeGreaterThanOrEqual(13);
	});
});

describe('the toolbar', () => {
	it('shares the public page, and only where there is one', async () => {
		const none = open(held);
		expect(none.all('button[aria-label="Share"]')).toHaveLength(0);
		none.unmount();
		const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue();
		Object.defineProperty(navigator, 'share', { value: share, configurable: true });
		try {
			const { getByRole } = open(held, { shareURL: 'https://site.example/s/ACME' });
			await getByRole('button', { name: 'Share' }).click();
			expect(share.mock.calls[0][0].url).toMatch(/^https:\/\/site\.example\/s\/ACME\?/);
		} finally {
			Reflect.deleteProperty(navigator, 'share');
		}
	});

	it('keeps the portfolio in the address on every tab, and still marks the open one', () => {
		const { one } = open({
			portfolio: 'p2',
			activeTab: 'news'
		});
		const tabs = [...one('nav[aria-label="ACME sections"]').querySelectorAll('a')];
		expect(tabs.length).toBeGreaterThan(5);
		for (const tab of tabs) expect(tab.getAttribute('href')).toMatch(/^[^?]+\?portfolio=p2$/);
		expect(tabs.filter((tab) => tab.ariaCurrent === 'page').map((tab) => tab.innerText)).toEqual([
			'News'
		]);
	});

	it('adds nothing to the tabs without one', () => {
		const { one } = open();
		const tabs = [...one('nav[aria-label="ACME sections"]').querySelectorAll('a')];
		expect(tabs.map((tab) => tab.getAttribute('href')).join()).not.toContain('?');
	});

	// The width of the bar in the app at that window width.
	it.each([
		[640, 593],
		[660, 613],
		[700, 653],
		[768, 721],
		[1024, 713]
	])('leaves room to type in Portuguese at %i px, also after a failure', async (width, bar) => {
		await browser.viewport(width, 900);
		app.locale = 'pt-PT';
		const { root, one, getByRole, text } = open({}, { shareURL: 'https://site.example/s/ACME' });
		root.style.width = `${bar}px`;
		const field = () => box(one('input[type="search"]')).width;
		expect(field()).toBeGreaterThanOrEqual(190);
		await getByRole('button', { name: translate('pt-PT', 'Watch stock') }).click();
		await vi.waitFor(() => expect(text()).toContain(translate('pt-PT', 'Failed to add symbol')));
		expect(field()).toBeGreaterThanOrEqual(190);
		const row = one('.stock-toolbar .row');
		expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
	});

	it('finds another stock', async () => {
		answers['/dashboard/search'] = {
			results: [{ symbol: 'NEXT', name: 'Next Inc', exchange: 'NYSE', href: '/portfolio/NEXT' }]
		};
		const { getByRole } = open();
		await getByRole('searchbox').fill('next');
		await expect.element(getByRole('option')).toHaveTextContent('Next Inc');
	});

	it('offers nothing to do when the stock did not load', () => {
		const { root, all } = open({ ...held, hasLoadError: true, errorMessage: 'No.' });
		expect(all('h1')).toHaveLength(0);
		expect(root.innerText).not.toMatch(/Manage position|Add to holdings|Watch/);
	});
});
