import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { cadenceZonesModel } from '#lib/features/cadence/zones/model.js';
import { zone } from '#lib/features/stock/cadence/fixtures.js';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/cadence'), data: { locale: 'en' } }
}));

const navigation = vi.hoisted(() => ({ after: [] as ((n: unknown) => void)[] }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn<() => Promise<void>>(),
	invalidateAll: vi.fn<() => Promise<void>>(),
	afterNavigate: (callback: (n: unknown) => void) => navigation.after.push(callback)
}));

const ready = (symbol: string, cappedZone = 'x3') => ({
	symbol,
	status: 'ready',
	confirmed: zone({ cappedZone }),
	forming: null
});
const pageData = (
	symbols: ReturnType<typeof ready>[],
	pick: string[] = [],
	scope = 'holdings'
) => ({
	scope,
	pick,
	mood: Promise.resolve(null),
	zones: Promise.resolve({ state: 'ok', model: cadenceZonesModel(symbols as never) })
});
const open = (data: ReturnType<typeof pageData>) => render(Page, { data } as never);
const next = '[data-testid="share-bar"] [data-nq-btn="primary"]';

it('picks stocks in order, across both lists', async () => {
	const screen = await open(pageData([ready('A'), ready('B'), ready('SHORT', 'insufficient')]));
	expect(screen.getByRole('checkbox').elements()).toHaveLength(0);
	await screen.getByRole('button', { name: 'Share stocks' }).click();
	expect(screen.container.querySelector(next)?.getAttribute('href')).toBeNull();
	await expect.element(screen.getByRole('checkbox', { name: /SHORT/ })).toBeDisabled();
	await screen.getByRole('checkbox', { name: /^B/ }).click();
	await screen.rerender({ data: pageData([ready('W')], [], 'watchlist') } as never);
	await screen.getByRole('checkbox', { name: /^W/ }).click();
	await expect.element(screen.getByTestId('share-bar')).toHaveTextContent('2 of 10 picked');
	expect(screen.container.querySelector(next)?.getAttribute('href')).toBe(
		'/cadence/share?symbols=B,W'
	);
	await screen.getByRole('button', { name: 'Cancel' }).click();
	expect(screen.getByRole('checkbox').elements()).toHaveLength(0);
});

it('stops at 10, and still lets go of one', async () => {
	const all = Array.from('ABCDEFGHIJK');
	const screen = await open(
		pageData(
			all.map((s) => ready(s)),
			all.slice(0, 10)
		)
	);
	await expect.element(screen.getByRole('checkbox', { name: /^K/ })).toBeDisabled();
	await screen.getByRole('checkbox', { name: /^A/ }).click();
	await expect.element(screen.getByRole('checkbox', { name: /^K/ })).toBeEnabled();
});

it('gets the picks back with the Back button, and only then', async () => {
	const screen = await open(pageData([ready('A'), ready('B')]));
	const from = {
		route: { id: '/(app)/cadence/share' },
		url: new URL('http://localhost/cadence/share?symbols=B,A')
	};
	const arrive = navigation.after.at(-1)!;
	arrive({ type: 'link', from });
	expect(screen.getByRole('checkbox').elements()).toHaveLength(0);
	arrive({ type: 'popstate', from });
	await expect.element(screen.getByTestId('share-bar')).toHaveTextContent('2 of 10 picked');
	expect(screen.container.querySelector(next)?.getAttribute('href')).toBe(
		'/cadence/share?symbols=B,A'
	);
});
