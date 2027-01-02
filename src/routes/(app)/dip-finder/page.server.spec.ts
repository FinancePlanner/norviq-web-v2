import { beforeEach, expect, test, vi } from 'vitest';

const loadDips = vi.hoisted(() => vi.fn<(event: unknown, scope: string) => Promise<string>>());
vi.mock('#lib/features/dips/load.server.js', () => ({ loadDips }));
const { load } = await import('./+page.server.js');

beforeEach(() => {
	loadDips.mockReset().mockResolvedValue('the list');
});

test.each([
	['', 'holdings'],
	['?scope=holdings&ref=m1', 'holdings'],
	['?scope=watchlist', 'watchlist'],
	['?scope=watchlist&ref=high52w', 'watchlist'],
	['?scope=other', 'holdings']
])('“%s” asks for the %s', async (query, scope) => {
	const event = { url: new URL(`http://localhost/dip-finder${query}`) };
	const data = (await load(event as never)) as { scope: string; dips: Promise<unknown> };
	expect(data.scope).toBe(scope);
	expect(loadDips.mock.calls).toEqual([[event, scope]]);
	// Streamed: the page gets the promise and shows a skeleton meanwhile.
	expect(data.dips).toBeInstanceOf(Promise);
});
