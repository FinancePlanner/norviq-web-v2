import { expect, test, vi } from 'vitest';

let incomplete = false;
vi.mock('#lib/server/env.js', async (original) => ({
	...(await original<typeof import('#lib/server/env.js')>()),
	config: () => ({}),
	publicPagesEnabled: () => true
}));
vi.mock('#lib/features/public/stock/load.server.js', async (original) => ({
	...(await original<typeof import('#lib/features/public/stock/load.server.js')>()),
	cachedPublicStock: () => Promise.resolve({ incomplete })
}));

const { load } = await import('./+page.server.js');

async function cacheControl(isAuthenticated: boolean) {
	const setHeaders = vi.fn<(headers: Record<string, string>) => void>();
	await load({
		params: { symbol: 'AAPL' },
		locals: { session: { isAuthenticated } },
		setHeaders
	} as unknown as Parameters<typeof load>[0]);
	return setHeaders.mock.calls[0][0]['Cache-Control'];
}

test('only a whole page may be kept', async () => {
	expect(await cacheControl(false)).toBe('public, max-age=900');
	expect(await cacheControl(true)).toBe('private, max-age=900');
	incomplete = true;
	expect(await cacheControl(false)).toBe('no-store');
	expect(await cacheControl(true)).toBe('no-store');
});
