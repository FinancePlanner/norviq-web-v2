import { beforeEach, expect, test, vi } from 'vitest';

type Options = { query: Record<string, string>; headers: Record<string, string> };
const asked: { path: string; opts: Options }[] = [];
let answer: () => Response = () => new Response(null, { status: 500 });
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	// eslint-disable-next-line @typescript-eslint/require-await -- async so a throw is a rejection
	apiFetch: async (_e: unknown, _m: string, path: string, _b: unknown, opts: Options) => {
		asked.push({ path, opts });
		return answer();
	}
}));

const stock = await import('../../../../routes/(app)/cadence/share/stocks/[symbol].png/+server.js');
const overview = await import('../../../../routes/(app)/cadence/share/overview.png/+server.js');

const event = (path: string, params = {}, { signedIn = true, etag = '' } = {}) => {
	const url = new URL(`https://norviq.test/cadence/share/${path}`);
	return {
		params,
		url,
		request: new Request(url, { headers: etag ? { 'If-None-Match': etag } : {} }),
		locals: { session: { auth: signedIn ? { username: 'u' } : null } }
	} as never;
};

beforeEach(() => {
	asked.length = 0;
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	answer = () =>
		new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
			headers: {
				'Content-Type': 'image/png',
				'Cache-Control': 'private, max-age=60',
				ETag: '"a"',
				'Set-Cookie': 'leak=1'
			}
		});
});

test('passes a stock image on with the session of the caller', async () => {
	const res = await stock.GET(
		event('stocks/BRK.B.png?shape=portrait&lang=pt-PT', { symbol: 'BRK.B' })
	);
	expect(res.status).toBe(200);
	expect(asked[0].path).toBe('/v1/cadence/share/stocks/BRK.B');
	expect(asked[0].opts.query).toEqual({ shape: 'portrait', lang: 'pt-PT' });
	expect(asked[0].opts).not.toHaveProperty('auth');
	expect(res.headers.get('cache-control')).toBe('private, max-age=60');
	expect(res.headers.get('set-cookie')).toBeNull();
});

test('a symbol cannot leave its path, and an unknown shape is the wide one', async () => {
	await stock.GET(event('stocks/x.png?shape=huge', { symbol: '../../me' }));
	expect(asked[0].path).toBe('/v1/cadence/share/stocks/..%2F..%2Fme');
	expect(asked[0].opts.query).toEqual({ shape: 'wide', lang: 'en' });
});

test('the overview keeps the order of the set', async () => {
	await overview.GET(event('overview.png?symbols=b,a,b'));
	expect(asked[0].path).toBe('/v1/cadence/share/overview');
	expect(asked[0].opts.query).toEqual({ symbols: 'B,A', shape: 'wide', lang: 'en' });
	expect((await overview.GET(event('overview.png'))).status).toBe(400);
	expect(asked).toHaveLength(1);
});

test('signed out never reaches the backend; an unchanged image is a 304', async () => {
	expect(
		(await stock.GET(event('stocks/A.png', { symbol: 'A' }, { signedIn: false }))).status
	).toBe(401);
	expect(asked).toEqual([]);
	answer = () => new Response(null, { status: 304, headers: { ETag: '"a"' } });
	expect((await stock.GET(event('stocks/A.png', { symbol: 'A' }, { etag: '"a"' }))).status).toBe(
		304
	);
	expect(asked[0].opts.headers['If-None-Match']).toBe('"a"');
});

test.each([
	[404, 404],
	[401, 401],
	[429, 502],
	[503, 502]
])('a backend %i is a %i that is not cached', async (status, want) => {
	answer = () => new Response('{"reason":"internal detail"}', { status });
	const res = await stock.GET(event('stocks/A.png', { symbol: 'A' }));
	expect(res.status).toBe(want);
	expect(res.headers.get('cache-control')).toBe('no-store');
	expect(await res.text()).not.toContain('internal detail');
});
