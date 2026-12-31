import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page as browser } from 'vitest/browser';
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
import QueryHarness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import DetailPage from '../DetailPage.svelte';
import type { DetailViewModel } from '../detail.js';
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
	asked = [];
	const real = window.fetch;
	vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		// vitest's own requests.
		if (!url.startsWith('/')) return real(input, init);
		asked.push({ method: init?.method ?? 'GET', url });
		const answer = answers[url.split('?')[0]];
		return Promise.resolve(
			answer === undefined ? new Response(null, { status: 404 }) : Response.json(answer)
		);
	});
});
afterEach(() => vi.restoreAllMocks());

type Extra = { series?: PriceSeries | null | Promise<PriceSeries | null>; shareURL?: string };

function open(over: Partial<DetailViewModel> = {}, extra: Extra = {}) {
	const vm = detail(over);
	const props = { vm, isPro: vm.isPro, series: closes(), today: TODAY, shareURL: '', ...extra };
	const screen = render(QueryHarness, { props: { Page: DetailPage, props } });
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
	return { getByRole, unmount, root, all, one, card, text: () => root.innerText };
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
		address.url = new URL('http://x/portfolio/acme?portfolio=p2');
		const { all, card } = open(held);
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
		await expect.element(getByRole('status')).toHaveTextContent('Added to watchlist');
		expect(asked).toContainEqual({ method: 'POST', url: '/portfolio/watchlist?/add' });
	});
});

describe('the header', () => {
	it('has no day change until the quote is there', async () => {
		delete answers['/portfolio/ACME/quote'];
		const { one, text } = open(held);
		await vi.waitFor(() => expect(asked.some((a) => a.url.endsWith('/quote'))).toBe(true));
		expect(one('[data-testid="day-change"]').innerText).toMatch(/^—/);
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

	it('stands over every tab', () => {
		const { one } = open(
			{ activeTab: 'news', news: { hasData: false, articles: [] } },
			{
				series: null
			}
		);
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
		expect(card('Analysts')!.querySelector('a[href="/portfolio/ACME/sentiment"]')).not.toBeNull();
	});

	it('locks and sells nothing while the plan is unknown', () => {
		const { text, card } = open({ billingUnknown: true });
		expect(text()).not.toContain('See plans');
		expect(card('Key figures')!.innerText).not.toContain('Pro');
		expect(card('Analysts')).not.toBeNull();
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

	it('scrolls the tabs inside their row, with the active one in view', async () => {
		const { one } = open(
			{ activeTab: 'news', news: { hasData: false, articles: [] } },
			{
				series: null
			}
		);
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
