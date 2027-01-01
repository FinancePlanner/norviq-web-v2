import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { translate } from '#lib/i18n/index.js';
import QueryHarness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import { closeDialog, openDialog } from '#lib/components/norviq/tui/dialog/index.js';
import type { ValuationResult } from '../detail.js';
import DetailPage from '../DetailPage.svelte';
import { detail, pro, TODAY } from '../overview/__fixtures__/detail.js';

const nav = vi.hoisted(() => ({
	goto: vi.fn<() => Promise<void>>(),
	invalidateAll: vi.fn<() => Promise<void>>()
}));
vi.mock('$app/navigation', () => ({ ...nav, beforeNavigate: () => {} }));
vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/portfolio/nvda') }
}));

/** A promise settled by hand. */
function held<T>() {
	let settle!: (value: T) => void;
	const promise = new Promise<T>((resolve) => {
		settle = resolve;
	});
	return { promise, settle };
}
const settled = () =>
	new Promise((done) => {
		setTimeout(done, 50);
	});

const SAVE = 'Could not save valuation. Check your ranges and try again.';
const notSaved = (symbol: string) =>
	`The valuation of ${symbol} was not saved. Open it and try again.`;
const noAnswer = (symbol: string) =>
	`No answer from Norviq. The valuation of ${symbol} may have been saved: open it to check before you try again.`;
/** The same, in the form itself. */
const UNSURE =
	'No answer from Norviq. It may have been saved: close this form and open it again to check.';

const form = (symbol: string): ValuationResult => ({
	panel: 'form',
	vm: {
		symbol,
		exists: true,
		bearLow: '80',
		bearHigh: '100',
		baseLow: '120',
		baseHigh: '140',
		bullLow: '160',
		bullHigh: '200.5',
		rationale: '',
		targetDate: ''
	}
});
const json = (result: ValuationResult) => Response.json(result);
const down = () => new Response('', { status: 502 });
const saved = (symbol: string) => json({ redirect: '/portfolio/' + symbol.toLowerCase() });

type Answer = () => Promise<Response> | Response;
/** What the server says, by stock. */
let loads: Record<string, Answer>;
let saves: Record<string, Answer>;
/** The stock of every form sent. */
let sent: string[];

beforeEach(async () => {
	await page.viewport(1440, 900);
	nav.goto.mockReset().mockResolvedValue();
	nav.invalidateAll.mockReset().mockResolvedValue();
	sent = [];
	saves = {};
	loads = { NVDA: () => json(form('NVDA')), AMD: () => json(form('AMD')) };
	const real = window.fetch;
	vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		// vitest's own requests.
		if (!url.startsWith('/')) return real(input, init);
		const symbol = /^\/portfolio\/(\w+)\/valuation\/edit$/.exec(url)?.[1];
		if (!symbol) return Promise.resolve(new Response(null, { status: 404 }));
		const save = init?.method === 'POST';
		if (save) sent.push(symbol);
		// As the browser does it: a request that is given up rejects.
		return new Promise((resolve, reject) => {
			init?.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error));
			Promise.resolve((save ? saves : loads)[symbol]()).then(resolve, reject);
		});
	});
});
afterEach(() => vi.restoreAllMocks());

const dialog = () => document.querySelector<HTMLDialogElement>('#valuation-action-dialog dialog')!;
const field = (name = 'bear_low') =>
	dialog().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const submit = () => dialog().querySelector('form')!.requestSubmit();
const alerts = () =>
	[...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent.trim());

/** The page of one stock; `show` is the way to another one. */
function stock(first: string) {
	const props = (symbol: string) => ({
		vm: detail({ ...pro, symbol, hasValuation: true, bearRange: '$80.00 - $100.00' }),
		isPro: true,
		series: null,
		forecast: null,
		sentiment: null,
		today: TODAY,
		shareURL: ''
	});
	const screen = render(QueryHarness, { props: { Page: DetailPage, props: props(first) } });
	const edit = () =>
		[...screen.container.querySelectorAll('button')]
			.find((b) => b.textContent.trim() === 'Edit valuation')!
			.click();
	return {
		edit,
		/** Without a connection, loading again replaces the page with that of an error. */
		offline: () =>
			nav.invalidateAll.mockImplementation(async () => {
				await screen.unmount();
			}),
		show: (symbol: string) => screen.rerender({ props: { props: props(symbol) } }),
		async open(symbol: string) {
			edit();
			await settled();
			await vi.waitFor(() => expect(dialog().innerText).toContain(`Edit valuation - ${symbol}`));
		}
	};
}
const cancel = () => dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
async function close() {
	cancel();
	await vi.waitFor(() => expect(dialog().open).toBe(false));
}

describe('the valuation dialog', () => {
	it.each([
		['the API refuses', () => json({ panel: 'error', message: SAVE })],
		['the page is down', down]
	])('says that the save failed and keeps what was typed when %s', async (_name, refusal) => {
		const nvda = stock('NVDA');
		await nvda.open('NVDA');
		await userEvent.fill(page.elementLocator(field()), '81.25');
		saves.NVDA = refusal;
		submit();
		await vi.waitFor(() => expect(alerts()).toEqual([SAVE]));
		expect(field().value).toBe('81.25');
		expect(nav.invalidateAll).not.toHaveBeenCalled();

		saves.NVDA = () => saved('NVDA');
		submit();
		await vi.waitFor(() => expect(dialog().open).toBe(false));
		expect(nav.invalidateAll).toHaveBeenCalledOnce();
	});

	it('sends the form once while the answer is not here', async () => {
		const nvda = stock('NVDA');
		await nvda.open('NVDA');
		const late = held<Response>();
		saves.NVDA = () => late.promise;
		submit();
		submit();
		expect(sent).toEqual(['NVDA']);
		late.settle(json({ panel: 'error', message: SAVE }));
		await vi.waitFor(() => expect(alerts()).toEqual([SAVE]));
	});

	it('says so when the form cannot be loaded, and shows none of before', async () => {
		const nvda = stock('NVDA');
		await nvda.open('NVDA');
		await close();
		loads.NVDA = down;
		nvda.edit();
		await vi.waitFor(() => expect(alerts()).toEqual(["Couldn't load the form. Try again."]));
		expect(dialog().querySelector('form')).toBeNull();
	});

	it('drops a form that comes after that of another opening', async () => {
		const late = held<Response>();
		loads.NVDA = () => late.promise;
		const nvda = stock('NVDA');
		nvda.edit();
		await vi.waitFor(() => expect(dialog().open).toBe(true));
		await close();
		await nvda.show('AMD');
		await nvda.open('AMD');
		late.settle(json(form('NVDA')));
		await settled();
		expect(dialog().innerText).toContain('Edit valuation - AMD');
	});

	it('gives up a save that gets no answer, and does not call it lost', async () => {
		const limits: number[] = [];
		const given: AbortController[] = [];
		vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
			limits.push(ms);
			given.push(new AbortController());
			return given.at(-1)!.signal;
		});
		const nvda = stock('NVDA');
		nvda.offline();
		await nvda.open('NVDA');
		await userEvent.fill(page.elementLocator(field()), '81.25');
		saves.NVDA = () => new Promise(() => {});
		submit();
		await settled();
		expect(sent).toEqual(['NVDA']);
		expect(limits.at(-1)).toBe(30_000);
		given.at(-1)!.abort(new DOMException('', 'TimeoutError'));
		await vi.waitFor(() => expect(alerts()).toEqual([UNSURE]));
		await settled();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		expect(field().value).toBe('81.25');

		nav.invalidateAll.mockResolvedValue();
		saves.NVDA = () => saved('NVDA');
		submit();
		await vi.waitFor(() => expect(dialog().open).toBe(false));
		expect(sent).toEqual(['NVDA', 'NVDA']);
		expect(nav.invalidateAll).toHaveBeenCalledOnce();
	});
});

/** NVDA's form is sent and closed, and the page is that of AMD. */
async function left() {
	const late = held<Response>();
	saves.NVDA = () => late.promise;
	const at = stock('NVDA');
	await at.open('NVDA');
	submit();
	await close();
	await at.show('AMD');
	return { at, late };
}
/** AMD's form, with something typed. */
async function typing(at: ReturnType<typeof stock>) {
	await at.open('AMD');
	const input = field();
	input.value = '7';
	return () => dialog().open && input.isConnected && input.value === '7';
}

describe('a valuation left while it is saved', () => {
	it.each([
		['refused', () => json({ panel: 'error', message: SAVE }), notSaved('NVDA')],
		['down', down, notSaved('NVDA')],
		['no answer', () => Promise.reject(new TypeError()), noAnswer('NVDA')]
	])('is told once, with its stock (%s)', async (_name, answer, sentence) => {
		const { at, late } = await left();
		at.offline();
		late.settle(answer() as Response);
		await vi.waitFor(() => expect(alerts()).toEqual([sentence]));
		await settled();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		expect(dialog().open).toBe(true);
		expect(dialog().querySelector('form')).toBeNull();
		await close();
		await at.open('AMD');
		expect(alerts()).toEqual([]);
		await close();
		await settled();
		expect(dialog().open).toBe(false);
	});

	it.each([
		['fails', down, notSaved('NVDA')],
		['gets no answer', () => Promise.reject(new TypeError()), noAnswer('NVDA')]
	])('leaves the form of another stock alone when it %s, and tells of it after', async (...of) => {
		const [, answer, sentence] = of;
		const { at, late } = await left();
		at.offline();
		const untouched = await typing(at);
		late.settle(answer() as Response);
		await settled();
		expect(untouched()).toBe(true);
		expect(alerts()).toEqual([]);
		cancel();
		await vi.waitFor(() => expect(alerts()).toEqual([sentence]));
		await settled();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
	});

	it('waits for the form of a position too', async () => {
		const { late } = await left();
		openDialog('position-action-dialog');
		await settled();
		late.settle(down());
		await settled();
		expect(dialog().open).toBe(false);
		closeDialog('position-action-dialog');
		await vi.waitFor(() => expect(alerts()).toEqual([notSaved('NVDA')]));
	});

	it('is still told when it failed before the other form was there', async () => {
		const { at, late } = await left();
		const slow = held<Response>();
		loads.AMD = () => slow.promise;
		at.edit();
		await vi.waitFor(() => expect(dialog().open).toBe(true));
		late.settle(down());
		await settled();
		slow.settle(json(form('AMD')));
		await vi.waitFor(() => expect(dialog().innerText).toContain('Edit valuation - AMD'));
		expect(alerts()).toEqual([]);
		cancel();
		await vi.waitFor(() => expect(alerts()).toEqual([notSaved('NVDA')]));
	});

	it('leaves the form of another stock alone when it is saved, and loads after', async () => {
		const { at, late } = await left();
		const untouched = await typing(at);
		late.settle(saved('NVDA'));
		await settled();
		expect(untouched()).toBe(true);
		expect(nav.goto).not.toHaveBeenCalled();
		expect(nav.invalidateAll).not.toHaveBeenCalled();
		await close();
		await vi.waitFor(() => expect(nav.invalidateAll).toHaveBeenCalledOnce());
		await settled();
		expect(dialog().open).toBe(false);
	});

	it.each([
		['fails', down, [notSaved('NVDA')], 1],
		['is saved', () => saved('NVDA'), [], 2]
	])(
		'does not hold back the save of another stock (it %s after)',
		async (_name, answer, told, loaded) => {
			const { at, late } = await left();
			await at.open('AMD');
			const second = held<Response>();
			saves.AMD = () => second.promise;
			submit();
			expect(sent).toEqual(['NVDA', 'AMD']);
			second.settle(saved('AMD'));
			await vi.waitFor(() => expect(dialog().open).toBe(false));
			expect(nav.invalidateAll).toHaveBeenCalledOnce();
			late.settle(answer());
			await settled();
			expect(alerts()).toEqual(told);
			expect(dialog().open).toBe(told.length > 0);
			expect(nav.invalidateAll).toHaveBeenCalledTimes(loaded);
		}
	);

	it('keeps the failure of the other stock in its form when this one answers later', async () => {
		const { at, late } = await left();
		await at.open('AMD');
		saves.AMD = () => json({ panel: 'error', message: SAVE });
		submit();
		await vi.waitFor(() => expect(alerts()).toEqual([SAVE]));
		late.settle(saved('NVDA'));
		await settled();
		expect(alerts()).toEqual([SAVE]);
		expect(dialog().open).toBe(true);
	});
});

it('has its sentences in Portuguese', () => {
	for (const sentence of [notSaved('%@'), noAnswer('%@'), UNSURE])
		expect(translate('pt-PT', sentence), sentence).not.toBe(sentence);
});
