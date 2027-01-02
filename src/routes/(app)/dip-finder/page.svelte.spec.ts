import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { distances, item } from '#lib/features/dips/fixtures.js';
import type { DipScope } from '#lib/features/dips/types.js';
import Page from './+page.svelte';

// The two parts of `page` the router changes, and replaceState doing its part of it.
const app = vi.hoisted(() => ({
	go: (_path: string, _shown?: string) => {},
	replaced: [] as string[]
}));
vi.mock('$app/state', () => {
	let url = $state.raw(new URL('http://localhost/dip-finder'));
	let shallow = $state.raw<{ url: URL } | null>(null);
	// `shown` is the address a replaced entry carries; the router keeps the page's own in `url`.
	app.go = (path, shown) => {
		url = new URL(path, 'http://localhost');
		shallow = shown ? { url: new URL(shown, 'http://localhost') } : null;
	};
	return {
		page: {
			data: { locale: 'en' },
			get url() {
				return url;
			},
			get shallow() {
				return shallow;
			},
			set shallow(next) {
				shallow = next;
			}
		}
	};
});
const goto = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock('$app/navigation', async () => {
	const { page } = (await import('$app/state')) as unknown as {
		page: { shallow: { url: URL } | null };
	};
	return {
		goto,
		invalidateAll: goto,
		replaceState: (path: string) => {
			app.replaced.push(path);
			page.shallow = { url: new URL(path, 'http://localhost') };
		}
	};
});

const byHigh = distances(-0.02);
byHigh.high52w = -0.4;
const data = (scope: DipScope) => ({
	scope,
	dips: Promise.resolve({
		state: 'ok' as const,
		list: {
			asOf: '2026-12-18',
			items: [item('NEAR', -0.02, { distances: byHigh }), item('DEEP', -0.2)]
		}
	})
});
const open = (path: string, scope: DipScope = 'holdings') => {
	app.go(path);
	return render(Page, { data: data(scope) } as never);
};
const order = (root: Element) =>
	[...root.querySelectorAll('tbody strong')].map((symbol) => symbol.textContent);

beforeEach(() => {
	app.replaced.length = 0;
	goto.mockClear();
});

it('keeps the comparison when the list switches', async () => {
	const screen = await open('/dip-finder?scope=holdings&ref=high52w');
	const watchlist = screen.getByRole('link', { name: 'Watchlist' });
	await expect
		.element(watchlist)
		.toHaveAttribute('href', '/dip-finder?scope=watchlist&ref=high52w');
	await expect
		.element(screen.getByRole('link', { name: 'Holdings' }))
		.toHaveAttribute('aria-current', 'page');
	app.go('/dip-finder?scope=watchlist&ref=high52w');
	await screen.rerender({ data: data('watchlist') } as never);
	await expect.element(watchlist).toHaveAttribute('aria-current', 'page');
	await expect.element(screen.getByRole('combobox')).toHaveValue('high52w');
});

it('sorts again and rewrites the URL without loading anything', async () => {
	const screen = await open('/dip-finder?scope=watchlist', 'watchlist');
	await expect.element(screen.getByRole('status')).toHaveTextContent('200-day average');
	expect(order(screen.container)).toEqual(['DEEP', 'NEAR']);
	const select = screen.getByRole('combobox');
	await select.selectOptions('52-week high');
	await expect.element(screen.getByRole('status')).toHaveTextContent('52-week high');
	expect(order(screen.container)).toEqual(['NEAR', 'DEEP']);
	expect(app.replaced).toEqual(['/dip-finder?scope=watchlist&ref=high52w']);
	expect(goto).not.toHaveBeenCalled();
	await expect
		.element(screen.getByRole('link', { name: 'Holdings' }))
		.toHaveAttribute('href', '/dip-finder?scope=holdings&ref=high52w');
	// Back lands on an entry with another comparison.
	app.go('/dip-finder?scope=watchlist&ref=m1');
	await expect.element(select).toHaveValue('m1');
	// Or on one whose comparison was replaced: what the address bar shows counts.
	app.go('/dip-finder?scope=watchlist&ref=m1', '/dip-finder?scope=watchlist&ref=y1');
	await expect.element(select).toHaveValue('y1');
});

it('reads an unknown comparison as the 200-day average', async () => {
	const screen = await open('/dip-finder?ref=other');
	await expect.element(screen.getByRole('combobox')).toHaveValue('sma200');
});
