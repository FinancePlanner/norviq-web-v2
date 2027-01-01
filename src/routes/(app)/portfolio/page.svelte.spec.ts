import { focusManager } from '@tanstack/svelte-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../layout.css';
// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import Harness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ url: '', locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	navigating: { type: null },
	page: {
		get data() {
			return { locale: app.locale };
		},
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
	updatedAt: '15:00:00',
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

type Reply = (url: string, method: string) => Response | Promise<Response>;
const server = {
	get: null as Reply | null,
	site: (() => new Response(null)) as Reply,
	poll: (() => new Response(null, { status: 503 })) as Reply,
	del: null as Reply | null
};
const calls: { url: string; method: string }[] = [];
beforeEach(() => {
	calls.length = 0;
	app.url = 'http://x/portfolio?portfolio=p1';
	app.locale = 'en';
	server.get = null;
	server.site = () => new Response(null);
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
			if (method === 'HEAD') return server.site(url, method);
			if (method === 'DELETE') {
				if (!server.del) throw new TypeError('offline');
				return server.del(url, method);
			}
			if (!url.startsWith('/portfolio/quotes') && server.get) return server.get(url, method);
			return server.poll(url, method);
		})
	);
});
afterEach(() => {
	focusManager.setFocused(undefined);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const mount = (over: Record<string, unknown> = {}) =>
	render(Harness, { props: { Page, props: { data: { vm: { ...vm(), ...over } } } } });
const text = (selector: string) =>
	document.querySelector(selector)!.textContent.replace(/\s+/g, ' ');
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

	it('asks for the page’s portfolio when the address names none', async () => {
		app.url = 'http://x/portfolio';
		await mount();
		await vi.waitFor(() => expect(polls().length).toBeGreaterThan(0));
		expect(polls()[0].url).toBe('/portfolio/quotes?portfolio=p1&range=1M');
	});

	it('asks for none when the page has none', async () => {
		app.url = 'http://x/portfolio';
		await mount({ selectedPortfolio: '' });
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

const maybe =
	'No answer from Norviq. This may have been saved: check your holdings before you try again.';

const gone =
	'No answer from Norviq. This may have gone through: check your holdings before you try again.';

describe('delete from the row menu', () => {
	const remove = async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(true);
		await userEvent.click(page.getByRole('button', { name: 'Actions for AAA' }));
		await userEvent.click(page.getByRole('button', { name: 'Delete position' }));
		await vi.waitFor(() =>
			expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([
				'/portfolio/positions/id-aaa?portfolio=p1'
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
		[
			'a server error',
			() => new Response(null, { status: 502 }),
			"Couldn't delete the position. Try again.",
			0
		],
		['no connection', null, gone, 1],
		['a server without an answer', () => new Response(null, { status: 504 }), gone, 1]
	])('says so on %s', async (_, reply, sentence, loads) => {
		server.del = reply;
		await mount();
		await remove();
		await vi.waitFor(() => expect(actionDialog().open).toBe(true));
		await expect.element(page.getByRole('alert')).toHaveTextContent(sentence);
		// The holding may be gone: the page is loaded once that was read.
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		actionDialog().dispatchEvent(new Event('cancel', { cancelable: true }));
		await vi.waitFor(() => expect(actionDialog().open).toBe(false));
		await new Promise((done) => {
			setTimeout(done, 60);
		});
		expect(nav.invalidateAll).toHaveBeenCalledTimes(loads);
	});

	it('keeps the page, without a connection to load it again', async () => {
		server.site = () => {
			throw new TypeError('offline');
		};
		await mount();
		await remove();
		await vi.waitFor(() => expect(actionDialog().open).toBe(true));
		actionDialog().dispatchEvent(new Event('cancel', { cancelable: true }));
		await vi.waitFor(() => expect(calls).toContainEqual({ url: '/robots.txt', method: 'HEAD' }));
		await new Promise((done) => {
			setTimeout(done, 60);
		});
		expect(nav.invalidateAll).not.toHaveBeenCalled();
	});

	it('follows the redirect of a delete that worked', async () => {
		server.del = () => Response.json({ redirect: '/portfolio' });
		await mount();
		await remove();
		await vi.waitFor(() => expect(nav.goto).toHaveBeenCalled());
		expect(document.querySelector('[role="alert"]')).toBeNull();
	});
});

describe('Try again after a load that failed', () => {
	it.each(['', '?portfolio=p2&range=1Y'])('keeps what the address names (%s)', async (search) => {
		app.url = 'http://x/portfolio' + search;
		await mount({ hasLoadError: true, errorMessage: 'No.' });
		const link = document.querySelector('a.portfolio-retry-btn')!;
		expect(link.getAttribute('href')).toBe('/portfolio' + search);
		// The same address again would not run the load: a full one does.
		expect(link.hasAttribute('data-sveltekit-reload')).toBe(true);
	});
});

describe('a way out of a portfolio that cannot open', () => {
	const other = () =>
		[...document.querySelectorAll('.portfolio-error a')].filter(
			(a) => a.getAttribute('href') === '/portfolio' && !a.hasAttribute('data-sveltekit-reload')
		);

	it.each([
		['en', 'View portfolio'],
		['pt-PT', 'Ver portefólio']
	] as const)('is offered in %s when the address names one', async (locale, label) => {
		app.locale = locale;
		app.url = 'http://x/portfolio?portfolio=p2';
		await mount({ hasLoadError: true, errorMessage: 'No.' });
		expect(other().map((a) => a.textContent.trim())).toEqual([label]);
	});

	it('is not there when the address names none', async () => {
		app.url = 'http://x/portfolio?range=1Y';
		await mount({ hasLoadError: true, errorMessage: 'No.' });
		expect(document.querySelectorAll('.portfolio-error a')).toHaveLength(1);
	});
});

const updatedLine = () => text('#portfolio-quotes-updated').trim();

describe('the line that says how fresh the figures are', () => {
	beforeEach(() => page.viewport(1280, 900));

	it.each([
		['en', 'Updated 15:00:00', 'Not refreshing: figures from', 'Updated'],
		['pt-PT', 'Atualizado 15:00:00', 'Sem atualização: valores das', 'Atualizado']
	] as const)('in %s says when the page does not refresh', async (locale, load, stale, ok) => {
		app.locale = locale;
		await mount();
		expect(updatedLine()).toBe(load);
		await vi.waitFor(() => expect(updatedLine()).toBe(`${stale} 15:00:00`));
		server.poll = () => Response.json(good);
		await pollAgain();
		await vi.waitFor(() => expect(updatedLine()).toBe(`${ok} 15:58:00`));
		server.poll = () => new Response(null, { status: 503 });
		await pollAgain();
		await vi.waitFor(() => expect(updatedLine()).toBe(`${stale} 15:58:00`));
		server.poll = () => Response.json(good);
		await pollAgain();
		await vi.waitFor(() => expect(updatedLine()).toBe(`${ok} 15:58:00`));
	});
});

describe('what a screen reader hears of the freshness', () => {
	beforeEach(() => page.viewport(1280, 900));
	const heard = () => document.querySelector('[role="status"].sr-only')!.textContent.trim();

	it('is silent on routine refreshes and speaks when they stop and start again', async () => {
		server.poll = () => Response.json(good);
		await mount();
		await vi.waitFor(() => expect(updatedLine()).toBe('Updated 15:58:00'));
		expect(heard()).toBe('');
		expect(document.querySelector('#portfolio-quotes-updated')!.getAttribute('role')).toBeNull();
		server.poll = () => new Response(null, { status: 503 });
		await pollAgain();
		await vi.waitFor(() => expect(heard()).toBe('Not refreshing: figures from 15:58:00'));
		server.poll = () => Response.json(good);
		await pollAgain();
		await vi.waitFor(() => expect(heard()).toBe('Refreshing again'));
	});
});

describe('while a failed poll is retried', () => {
	beforeEach(() => page.viewport(1280, 900));

	it('keeps saying so until a poll succeeds', async () => {
		await mount();
		const stale = 'Not refreshing: figures from 15:00:00';
		await vi.waitFor(() => expect(updatedLine()).toBe(stale));
		const heard = document.querySelector('[role="status"].sr-only')!;
		const said: string[] = [];
		const listener = new MutationObserver(() => said.push(heard.textContent.trim()));
		listener.observe(heard, { childList: true, characterData: true, subtree: true });
		let answer!: (r: Response) => void;
		server.poll = () =>
			new Promise<Response>((done) => {
				answer = done;
			});
		await pollAgain();
		await new Promise<void>((done) => {
			setTimeout(done, 100);
		});
		expect(updatedLine()).toBe(stale);
		expect(heard.textContent.trim()).toBe(stale);
		expect(said.filter((s) => s !== stale)).toEqual([]);
		answer(Response.json(good));
		await vi.waitFor(() => expect(updatedLine()).toBe('Updated 15:58:00'));
		listener.disconnect();
	});
});

describe('the portfolio picker', () => {
	const two = [
		{ id: 'p1', name: 'Main', mode: 'actual' },
		{ id: 'p2', name: 'Second', mode: 'actual' }
	];
	const picker = () => document.querySelector('#portfolio-scope') as HTMLSelectElement | null;
	const shown = () => [...(picker()?.options ?? [])].map((o) => o.text);
	const chosen = () => picker()!.selectedOptions[0].text;
	const open = (portfolios: typeof two, search: string) => {
		app.url = 'http://x/portfolio' + search;
		// The load's choice: the one in the address, else the first.
		const named = new URLSearchParams(search).get('portfolio');
		return mount({ portfolios, selectedPortfolio: named ?? portfolios[0]?.id ?? '' });
	};

	it('is not there without a portfolio', async () => {
		await open([], '');
		expect(picker()).toBeNull();
	});

	it.each(['', '?portfolio=p1'])('names the only portfolio (%s)', async (search) => {
		await open(two.slice(0, 1), search);
		expect(shown()).toEqual(['Main (actual)']);
		expect(chosen()).toBe('Main (actual)');
	});

	it.each([
		['', 'Main (actual)'],
		['?portfolio=p2', 'Second (actual)']
	])('offers each of two, and names the one on screen (%s)', async (search, name) => {
		await open(two, search);
		expect(shown()).toEqual(['Main (actual)', 'Second (actual)']);
		expect(chosen()).toBe(name);
	});
});

describe('a change to the holdings while a dialog is open', () => {
	beforeEach(() => page.viewport(1280, 900));

	it('waits for the dialog to close', async () => {
		await mount();
		await vi.waitFor(() => expect(polls().length).toBeGreaterThan(0));
		await userEvent.click(page.getByRole('button', { name: 'Add position' }).first());
		const add = () => document.querySelector<HTMLDialogElement>('#add-position-dialog dialog')!;
		await vi.waitFor(() => expect(add().open).toBe(true));
		const symbol = add().querySelector<HTMLInputElement>('input[name="symbol"]')!;
		await userEvent.fill(symbol, 'ZZZ');
		server.poll = () => Response.json({ ...good, rows: [] });
		await pollAgain();
		await new Promise<void>((done) => {
			setTimeout(done, 150);
		});
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		expect(symbol.value).toBe('ZZZ');
		await userEvent.keyboard('{Escape}');
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalled());
	});
});

describe('opening a second holding’s action', () => {
	beforeEach(() => page.viewport(1280, 900));

	const panel = (symbol: string) => () =>
		Response.json({
			panel: 'edit',
			form: {
				id: 'id-' + symbol.toLowerCase(),
				symbol,
				category: 'stock',
				shares: '4',
				buyPrice: '10',
				buyDate: '2026-01-02',
				notes: '',
				range: '1M',
				error: ''
			}
		});
	const edit = async (symbol: string) => {
		await userEvent.click(page.getByRole('button', { name: 'Actions for ' + symbol }));
		await userEvent.click(page.getByRole('button', { name: 'Edit' }));
	};
	const action = () => document.querySelector<HTMLDialogElement>('#position-action-dialog dialog')!;

	it('warns of a sale without an answer, which may be saved', async () => {
		const sale = { maxShares: '4', shares: '4', sellPrice: '10', sellDate: '2026-01-02' };
		const form = { id: 'id-aaa', symbol: 'AAA', ...sale, error: '' };
		server.get = () => Response.json({ panel: 'sell', form });
		await mount();
		await userEvent.click(page.getByRole('button', { name: 'Actions for AAA' }));
		await userEvent.click(page.getByRole('button', { name: 'Sell' }));
		await vi.waitFor(() => expect(action().querySelector('form')).not.toBeNull());
		server.get = () => {
			throw new TypeError('offline');
		};
		action().querySelector('form')!.requestSubmit();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent(/^No answer from Norviq\. This may have been saved/);
	});

	it('says that a save failed and keeps the form', async () => {
		server.get = panel('AAA');
		await mount();
		await edit('AAA');
		await vi.waitFor(() => expect(action().querySelector('form')).not.toBeNull());
		server.get = () => new Response(null, { status: 500 });
		action().querySelector('form')!.requestSubmit();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Failed to update position. Check your connection and try again.');
		expect(action().querySelector('form')).not.toBeNull();
	});

	it('shows an error, not the form of the one before, when the answer fails', async () => {
		server.get = panel('AAA');
		await mount({ positions: [position, { ...position, id: 'id-bbb', symbol: 'BBB' }] });
		await edit('AAA');
		await vi.waitFor(() => expect(action().querySelector('form')).not.toBeNull());
		await userEvent.keyboard('{Escape}');
		await vi.waitFor(() => expect(action().open).toBe(false));
		server.get = () => new Response(null, { status: 502 });
		await edit('BBB');
		await expect.element(page.getByRole('alert')).toHaveTextContent("Couldn't load the form.");
		expect(action().querySelector('form')).toBeNull();
	});
});

describe('a change whose form was left', () => {
	beforeEach(() => page.viewport(1280, 900));

	const PUT = '/portfolio/positions/id-aaa';
	const failed = 'Failed to update position. Check your connection and try again.';
	const redirect = () => Response.json({ redirect: '/portfolio' });
	const refused = () => new Response(null, { status: 500 });
	const offline = () => Promise.reject(new TypeError('offline'));
	const form = (id: string, over = {}) => ({
		id,
		symbol: id.slice(3).toUpperCase(),
		category: 'stock',
		shares: '4',
		buyPrice: '10',
		buyDate: '2026-01-02',
		notes: '',
		range: '1M',
		error: '',
		...over
	});
	const two = { positions: [position, { ...position, id: 'id-bbb', symbol: 'BBB' }] };
	const dialogOf = (name: string) =>
		document.querySelector<HTMLDialogElement>(`#${name}-dialog dialog`)!;
	const action = () => dialogOf('position-action');
	const add = () => dialogOf('add-position');
	const alerts = () =>
		[...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent.trim());
	const settle = () =>
		new Promise((done) => {
			setTimeout(done, 60);
		});
	const close = async (dialog: HTMLDialogElement) => {
		dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
		await vi.waitFor(() => expect(dialog.open).toBe(false));
	};

	/** The answer to a change, given when the test wants. */
	let give!: (answer: () => Response | Promise<Response>) => void;
	beforeEach(() => {
		const slow = new Promise<() => Response | Promise<Response>>((resolve) => {
			give = resolve;
		});
		const change = async () => (await slow)();
		server.del = change;
		server.get = (url, method) => {
			if (method !== 'GET') return change();
			return Response.json({ panel: 'edit', form: form(url.split('/')[3]) });
		};
	});

	const openEdit = async (symbol: string) => {
		await userEvent.click(page.getByRole('button', { name: 'Actions for ' + symbol }));
		await userEvent.click(page.getByRole('button', { name: 'Edit' }));
		await vi.waitFor(() => expect(action().textContent).toContain('Edit ' + symbol));
	};
	const type = (dialog: HTMLDialogElement) => {
		const shares = dialog.querySelector<HTMLInputElement>('input[name="shares"]')!;
		shares.value = '7';
		shares.dispatchEvent(new Event('input', { bubbles: true }));
		return () => dialog.open && shares.isConnected && shares.value === '7';
	};
	/** The next form, with something typed; it answers whether that is as it was. */
	const next = {
		'the next edit': async () => {
			await openEdit('BBB');
			return { untouched: type(action()), dialog: action() };
		},
		'the add form': async () => {
			await userEvent.click(page.getByRole('button', { name: 'Add position' }));
			await vi.waitFor(() => expect(add().open).toBe(true));
			return { untouched: type(add()), dialog: add() };
		}
	};
	const nexts = Object.keys(next) as (keyof typeof next)[];

	/** What was sent, and left before its answer. */
	const sent = {
		edit: async () => {
			await openEdit('AAA');
			action().querySelector('form')!.requestSubmit();
			await vi.waitFor(() => expect(calls).toContainEqual({ url: PUT, method: 'PUT' }));
			await close(action());
		},
		add: async () => {
			await userEvent.click(page.getByRole('button', { name: 'Add position' }));
			await vi.waitFor(() => expect(add().open).toBe(true));
			for (const [name, value] of Object.entries({ symbol: 'NEW', shares: '1', buy_price: '2' })) {
				const field = add().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
				field.value = value;
				field.dispatchEvent(new Event('input', { bubbles: true }));
			}
			add().querySelector<HTMLInputElement>('input[name="buy_date"]')!.value = '2026-01-02';
			add().querySelector('form')!.requestSubmit();
			await vi.waitFor(() =>
				expect(calls).toContainEqual({ url: '/portfolio/positions', method: 'POST' })
			);
			await close(add());
		},
		'row delete': async () => {
			vi.spyOn(window, 'confirm').mockReturnValue(true);
			await userEvent.click(page.getByRole('button', { name: 'Actions for AAA' }));
			await userEvent.click(page.getByRole('button', { name: 'Delete position' }));
			await vi.waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
		}
	};
	const changes = Object.keys(sent) as (keyof typeof sent)[];
	const undeleted = "Couldn't delete the position. Try again.";
	const pairs = changes.flatMap((change) => nexts.map((name) => [change, name] as const));

	it.each([
		['edit', 'a 500', refused, failed],
		[
			'edit',
			'a reason',
			() => Response.json({ panel: 'edit', form: form('id-aaa', { error: 'No.' }) }),
			'No.'
		],
		['add', 'no answer', offline, maybe],
		[
			'add',
			'a reason',
			() => Response.json({ panel: 'add', form: { ...vm().addPosition, error: 'Twice.' } }),
			'Twice.'
		]
	] as const)('is told of once when it failed (%s, %s)', async (change, _how, answer, sentence) => {
		await mount(two);
		await sent[change]();
		give(answer);
		await vi.waitFor(() => expect(alerts()).toEqual([sentence]));
		expect(action().open).toBe(true);
		expect(action().querySelector('form')).toBeNull();
		await close(action());
		await openEdit('BBB');
		expect(alerts()).toEqual([]);
		await close(action());
		await settle();
		expect(action().open).toBe(false);
	});

	it.each(pairs)('fails without a touch on what is open (%s, then %s)', async (change, name) => {
		await mount(two);
		await sent[change]();
		const { untouched, dialog } = await next[name]();
		give(refused);
		await settle();
		expect(untouched()).toBe(true);
		expect(alerts()).toEqual([]);
		dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
		const sentences = {
			edit: failed,
			add: 'Failed to create position. Check your connection and try again.',
			'row delete': undeleted
		};
		await vi.waitFor(() => expect(alerts()).toEqual([sentences[change]]));
		expect(action().open).toBe(true);
		await vi.waitFor(() => expect(add().open).toBe(false));
	});

	// A load resets what is typed.
	it.each(pairs)('loads the page only after what is open (%s, then %s)', async (change, name) => {
		await mount(two);
		await sent[change]();
		const { untouched, dialog } = await next[name]();
		give(redirect);
		await settle();
		expect(untouched()).toBe(true);
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		await close(dialog);
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
		expect(nav.goto).not.toHaveBeenCalled();
		expect(alerts()).toEqual([]);
	});

	it('does not put the form of a refused delete over the next one', async () => {
		await mount(two);
		await sent['row delete']();
		const { untouched, dialog } = await next['the next edit']();
		give(() => Response.json({ panel: 'edit', form: form('id-aaa', { error: 'A pilot’s.' }) }));
		await settle();
		expect(untouched()).toBe(true);
		dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
		await vi.waitFor(() => expect(alerts()).toEqual(['A pilot’s.']));
	});

	it('has the category of its own holding in the form of a refused delete', async () => {
		vi.spyOn(window, 'confirm').mockReturnValue(true);
		await mount(two);
		await openEdit('AAA');
		await close(action());
		await userEvent.click(page.getByRole('button', { name: 'Actions for BBB' }));
		await userEvent.click(page.getByRole('button', { name: 'Delete position' }));
		give(() =>
			Response.json({ panel: 'edit', form: form('id-bbb', { category: 'bond', error: 'No.' }) })
		);
		await vi.waitFor(() => expect(alerts()).toEqual(['No.']));
		expect(new FormData(action().querySelector('form')!).get('category')).toBe('bond');
	});

	it('loads the page once the add form without an answer is closed', async () => {
		await mount(two);
		await userEvent.click(page.getByRole('button', { name: 'Add position' }));
		await vi.waitFor(() => expect(add().open).toBe(true));
		for (const [name, value] of Object.entries({
			symbol: 'NEW',
			shares: '1',
			buy_price: '2',
			buy_date: '2026-01-02'
		}))
			add().querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = value;
		add().querySelector('form')!.requestSubmit();
		give(offline);
		await vi.waitFor(() => expect(alerts()).toEqual([maybe]));
		await settle();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		await close(add());
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
		await settle();
		expect(nav.invalidateAll).toHaveBeenCalledTimes(1);
	});

	// What was sent is not offered again.
	it('does not leave a saved holding in the add form', async () => {
		const { rerender } = await mount(two);
		const first = server.get!;
		server.get = (url, method) =>
			method === 'POST'
				? Response.json({
						panel: 'add',
						form: { ...vm().addPosition, symbol: 'NEW', error: 'Twice.' }
					})
				: first(url, method);
		const symbol = () => add().querySelector<HTMLInputElement>('input[name="symbol"]')!.value;
		await userEvent.click(page.getByRole('button', { name: 'Add position' }));
		add().querySelector('form')!.noValidate = true;
		add().querySelector('form')!.requestSubmit();
		await vi.waitFor(() => expect(alerts()).toEqual(['Twice.']));
		expect(symbol()).toBe('NEW');
		server.get = first;
		add().querySelector('form')!.requestSubmit();
		await vi.waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2));
		await close(add());
		give(redirect);
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
		await rerender({ props: { Page, props: { data: { vm: { ...vm(), ...two } } } } });
		await userEvent.click(page.getByRole('button', { name: 'Add position' }));
		await vi.waitFor(() => expect(symbol()).toBe(''));
		expect(alerts()).toEqual([]);
	});

	const typed = () =>
		['symbol', 'shares', 'buy_price', 'notes'].map(
			(name) => add().querySelector<HTMLInputElement>(`[name="${name}"]`)!.value
		);
	const openAdd = async () => {
		await userEvent.click(page.getByRole('button', { name: 'Add position' }));
		await vi.waitFor(() => expect(add().open).toBe(true));
	};

	it('opens an empty add form after one that was sent, and can send it at once', async () => {
		await mount(two);
		await sent.add();
		await openAdd();
		expect(typed()).toEqual(['', '', '', '']);
		add().querySelector('form')!.noValidate = true;
		add().querySelector('form')!.requestSubmit();
		await vi.waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2));
	});

	it('opens an empty add form after one that failed, was told of and closed', async () => {
		await mount(two);
		await openAdd();
		add().querySelector<HTMLInputElement>('input[name="symbol"]')!.value = 'NEW';
		add().querySelector('form')!.noValidate = true;
		give(offline);
		add().querySelector('form')!.requestSubmit();
		await vi.waitFor(() => expect(alerts()).toEqual([maybe]));
		expect(typed()[0]).toBe('NEW');
		await close(add());
		await openAdd();
		expect(typed()).toEqual(['', '', '', '']);
		expect(alerts()).toEqual([]);
	});

	it('keeps what was typed in an add form that was closed without sending it', async () => {
		await mount(two);
		await openAdd();
		type(add());
		await close(add());
		await openAdd();
		expect(typed()).toEqual(['', '7', '', '']);
	});

	it.each(changes)('goes nowhere once the page is left (%s)', async (change) => {
		const { unmount } = await mount(two);
		await sent[change]();
		await unmount();
		give(redirect);
		await settle();
		expect(nav.goto).not.toHaveBeenCalled();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
	});

	it('is loaded when nothing else is open', async () => {
		await mount(two);
		await sent.edit();
		give(redirect);
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledTimes(1));
		expect(nav.goto).not.toHaveBeenCalled();
	});
});

describe('the way from a holding to its stock', () => {
	const portfolios = [
		{ id: 'P1', name: 'Main', mode: 'actual' },
		{ id: 'p2', name: 'Second', mode: 'actual', isDefault: true }
	];
	const link = () =>
		document
			.querySelector('tr[data-symbol="AAA"] a, li[data-symbol="AAA"] a')!
			.getAttribute('href');

	it.each([
		['', 'p2', '/portfolio/aaa'],
		['?portfolio=P2', 'P2', '/portfolio/aaa'],
		['?portfolio=p1', 'p1', '/portfolio/aaa?portfolio=p1']
	])('names the portfolio when it is not the default one (%s)', async (search, id, href) => {
		app.url = 'http://x/portfolio' + search;
		server.poll = () => Response.json(good);
		await mount({ portfolios, selectedPortfolio: id });
		expect(link()).toBe(href);
		// Also in the rows a poll has laid over the page.
		await expect.element(page.getByText('$9.00').first()).toBeInTheDocument();
		expect(link()).toBe(href);
	});
});
