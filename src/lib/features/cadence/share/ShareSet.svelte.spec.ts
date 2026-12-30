import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ShareSetVM } from './load.server.js';
import type { ShareItem } from './model.js';
import ShareSet from './ShareSet.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const item = (symbol: string, held = false): ShareItem => ({
	symbol,
	name: `${symbol} Inc.`,
	lines: [
		{ kind: 'title', text: `${symbol} Inc. $${symbol}`, private: false },
		{ kind: 'price', text: 'Price: $64.09, 29 Dec 2026', private: false },
		...(held ? [{ kind: 'amount', text: 'Amount invested: $1,500.00', private: true }] : []),
		{ kind: 'footer', text: 'Not financial advice. norviq.org', private: false }
	]
});
const vm = (...items: ShareItem[]): ShareSetVM => ({ state: 'ok', set: { items, skipped: [] } });
const png = () =>
	new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
		headers: { 'Content-Type': 'image/png' }
	});

const pause = (ms: number) =>
	new Promise((done) => {
		setTimeout(done, ms);
	});
const fetched = vi.fn<(url: string) => Promise<Response>>();
const shared = vi.fn<(data: ShareData) => Promise<void>>();
const urls = () => fetched.mock.calls.map(([url]) => url);

beforeEach(() => {
	fetched.mockReset().mockImplementation(() => Promise.resolve(png()));
	shared.mockReset().mockResolvedValue();
	vi.stubGlobal('fetch', fetched);
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
	Object.defineProperty(navigator, 'share', { configurable: true, value: shared });
});
afterEach(() => {
	vi.unstubAllGlobals();
	Reflect.deleteProperty(navigator, 'canShare');
	Reflect.deleteProperty(navigator, 'share');
});

it('loads one image at a time, the overview first', async () => {
	const answers: (() => void)[] = [];
	fetched.mockImplementation(
		() =>
			new Promise((done) => {
				answers.push(() => done(png()));
			})
	);
	await render(ShareSet, { vm: vm(item('B'), item('A')), lang: 'en' });
	const want = [
		'/cadence/share/overview.png?symbols=B,A&shape=wide&lang=en',
		'/cadence/share/stocks/B.png?shape=wide&lang=en',
		'/cadence/share/stocks/A.png?shape=wide&lang=en'
	];
	for (let i = 0; i < want.length; i++) {
		await vi.waitFor(() => expect(urls()).toEqual(want.slice(0, i + 1)));
		await pause(30);
		expect(fetched).toHaveBeenCalledTimes(i + 1);
		answers[i]();
	}
});

it('shares a stock with its image and its edited text', async () => {
	const screen = await render(ShareSet, { vm: vm(item('A'), item('B')), lang: 'en' });
	const text = screen.getByRole('textbox', { name: 'Text: B' });
	await expect
		.element(text)
		.toHaveValue('2. B Inc. $B\nPrice: $64.09, 29 Dec 2026\nNot financial advice. norviq.org');
	await text.fill('My words');
	const button = screen.getByRole('button', { name: 'Share image: B' });
	await expect.element(button).toBeEnabled();
	await button.click();
	await vi.waitFor(() => expect(shared).toHaveBeenCalledOnce());
	const data = shared.mock.calls[0][0];
	expect(data.text).toBe('My words');
	expect(data.files?.map((f) => f.name)).toEqual(['norviq-cadence-b.png']);
});

it('keeps the own figures out until they are switched on, and never asks for them in a URL', async () => {
	const screen = await render(ShareSet, { vm: vm(item('A', true), item('B')), lang: 'en' });
	const a = screen.getByRole('textbox', { name: 'Text: A' });
	const b = screen.getByRole('textbox', { name: 'Text: B' });
	expect((a.element() as HTMLTextAreaElement).value).not.toContain('invested');
	// Only the figures there are get a switch.
	expect(screen.getByRole('switch').elements()).toHaveLength(2); // overview and amount
	const amount = screen.getByRole('switch', { name: 'Amount invested' });
	await amount.click();
	await expect
		.element(a)
		.toHaveValue(
			'1. A Inc. $A\nPrice: $64.09, 29 Dec 2026\nAmount invested: $1,500.00\nNot financial advice. norviq.org'
		);
	expect((b.element() as HTMLTextAreaElement).value).not.toContain('invested');
	await amount.click();
	expect((a.element() as HTMLTextAreaElement).value).not.toContain('invested');
	expect(urls().join()).not.toMatch(/amount|1,?500/i);
});

it('loads the other shape once, and no overview when it is off', async () => {
	const screen = await render(ShareSet, { vm: vm(item('A'), item('B')), lang: 'en' });
	await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(3));
	await screen.getByRole('switch', { name: 'Overview image' }).click();
	expect(screen.getByRole('heading', { name: 'Overview' }).elements()).toHaveLength(0);
	await screen.getByRole('button', { name: 'Portrait' }).click();
	await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(5));
	expect(
		urls()
			.slice(3)
			.every((u) => u.includes('/stocks/') && u.includes('portrait'))
	).toBe(true);
	await screen.getByRole('button', { name: 'Wide' }).click();
	await pause(50);
	expect(fetched).toHaveBeenCalledTimes(5);
});

it('goes on after a failed image and gets it on a retry', async () => {
	fetched.mockResolvedValueOnce(new Response('no', { status: 502 }));
	const screen = await render(ShareSet, { vm: vm(item('A'), item('B')), lang: 'en' });
	await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(3));
	await screen.getByRole('button', { name: 'Try again: Overview' }).click();
	await expect
		.element(screen.getByRole('img', { name: 'Cadence image of Overview' }))
		.toBeInTheDocument();
	expect(fetched).toHaveBeenCalledTimes(4);
});

it('has no overview or number for one stock, and stops loading when it is closed', async () => {
	let signal: AbortSignal | undefined;
	fetched.mockImplementation((...args: unknown[]) => {
		signal = (args[1] as RequestInit).signal ?? undefined;
		return new Promise(() => {});
	});
	const screen = await render(ShareSet, { vm: vm(item('A')), lang: 'en' });
	await vi.waitFor(() =>
		expect(urls()).toEqual(['/cadence/share/stocks/A.png?shape=wide&lang=en'])
	);
	expect(screen.getByRole('switch').elements()).toHaveLength(0);
	await expect
		.element(screen.getByRole('textbox'))
		.toHaveValue('A Inc. $A\nPrice: $64.09, 29 Dec 2026\nNot financial advice. norviq.org');
	await screen.unmount();
	expect(signal?.aborted).toBe(true);
});

it('names the stocks it left out', async () => {
	const set = { items: [], skipped: [{ symbol: 'NEW', reason: 'pending' }] };
	const screen = await render(ShareSet, { vm: { state: 'ok', set }, lang: 'en' });
	await expect.element(screen.getByTestId('share-skipped')).toHaveTextContent('NEW');
	await expect.element(screen.getByTestId('share-empty')).toBeVisible();
	expect(fetched).not.toHaveBeenCalled();
});
