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

const { GET } = await import('./+server.js');
type Event = Parameters<typeof GET>[0];

const get = (card: string, { query = '', signedIn = true, etag = '' } = {}) => {
	const url = new URL(`https://norviq.test/markets/share/${card}.png${query}`);
	return GET({
		params: { card },
		url,
		request: new Request(url, { headers: etag ? { 'If-None-Match': etag } : {} }),
		locals: { session: { auth: signedIn ? { username: 'u' } : null } }
	} as unknown as Event);
};

beforeEach(() => {
	asked.length = 0;
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	answer = () =>
		new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
			headers: {
				'Content-Type': 'image/png',
				'Cache-Control': 'private, max-age=300',
				ETag: '"a"',
				'Content-Disposition': 'inline; filename="norviq-heatmap-2026-12-28.png"',
				'Set-Cookie': 'leak=1'
			}
		});
});

test('passes the image on in the language of the URL', async () => {
	const res = await get('heatmap', { query: '?lang=pt-PT' });
	expect(res.status).toBe(200);
	expect(asked).toHaveLength(1);
	expect(asked[0].path).toBe('/v1/market/share/heatmap');
	expect(asked[0].opts.query).toEqual({ lang: 'pt-PT' });
	// No auth option means the caller's own session.
	expect(asked[0].opts).not.toHaveProperty('auth');
	expect(res.headers.get('content-type')).toBe('image/png');
	expect(res.headers.get('cache-control')).toBe('private, max-age=300');
	expect(res.headers.get('etag')).toBe('"a"');
	expect(res.headers.get('set-cookie')).toBeNull();
	expect(new Uint8Array(await res.arrayBuffer())).toHaveLength(4);
});

test('an unchanged image is a 304', async () => {
	answer = () => new Response(null, { status: 304, headers: { ETag: '"a"' } });
	const res = await get('mood', { etag: '"a"' });
	expect(asked[0].opts.headers['If-None-Match']).toBe('"a"');
	expect(res.status).toBe(304);
});

test('an unknown card or a signed-out request never reaches the backend', async () => {
	expect((await get('../me')).status).toBe(404);
	expect((await get('cadence')).status).toBe(404);
	expect((await get('mood', { signedIn: false })).status).toBe(401);
	expect(asked).toEqual([]);
});

test.each([
	[404, 404],
	[401, 401],
	[403, 502],
	[429, 502],
	[503, 502]
])('a backend %i is a %i that is not cached', async (status, want) => {
	answer = () => new Response('{"reason":"internal detail"}', { status });
	const res = await get('movers');
	expect(res.status).toBe(want);
	expect(res.headers.get('cache-control')).toBe('no-store');
	expect(await res.text()).not.toContain('internal detail');
});

test('a backend that does not answer is a 502', async () => {
	answer = () => {
		throw new Error('timeout');
	};
	expect((await get('movers')).status).toBe(502);
});

test('a comparison passes its companies on', async () => {
	const res = await get('comparison', { query: '?symbols=NVDA,AMD&lang=pt-PT' });
	expect(res.status).toBe(200);
	expect(asked[0].path).toBe('/v1/market/share/comparison');
	expect(asked[0].opts.query).toEqual({ lang: 'pt-PT', symbols: 'NVDA,AMD' });
});

test('a comparison says which company is not covered, and nothing else', async () => {
	answer = () =>
		Response.json({ reason: 'internal detail', details: { symbol: 'TSM' } }, { status: 422 });
	const res = await get('comparison', { query: '?symbols=NVDA,TSM' });
	expect(res.status).toBe(422);
	expect(res.headers.get('cache-control')).toBe('no-store');
	expect(await res.json()).toEqual({ symbol: 'TSM' });
	answer = () => new Response('not json', { status: 422 });
	expect(await (await get('comparison')).json()).toEqual({ symbol: '' });
	// The other cards have no such answer.
	expect((await get('movers')).status).toBe(502);
});
