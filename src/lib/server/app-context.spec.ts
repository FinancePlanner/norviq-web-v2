import { afterEach, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

// config() reads every key; a Proxy answers undefined (the default) for all but these.
vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ BACKEND_URL: 'http://backend.test' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);

const { loadSocialConfig } = await import('./app-context.js');

const reader = (accessToken: string) =>
	({
		request: new Request('https://norviq.test/'),
		getClientAddress: () => '192.0.2.1',
		locals: { session: { accessToken } }
	}) as unknown as RequestEvent;

afterEach(() => {
	vi.unstubAllGlobals();
});

// One copy serves every reader of the isolate, so one refused token must not
// switch the social pages off for the others.
it('does not cache social as off when one reader has a refused token', async () => {
	vi.stubGlobal('fetch', (_url: URL, init: { headers: Headers }) =>
		Promise.resolve(
			init.headers.get('Authorization') === 'Bearer good'
				? Response.json({ enabled: true })
				: Response.json({}, { status: 401 })
		)
	);
	expect((await loadSocialConfig(reader('expired'))).enabled).toBe(false);
	expect((await loadSocialConfig(reader('good'))).enabled).toBe(true);
	// Known now, so the cached copy answers.
	expect((await loadSocialConfig(reader('expired'))).enabled).toBe(true);
});
