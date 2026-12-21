import { beforeEach, expect, test, vi } from 'vitest';
import { detail, monthly, zone } from '#lib/features/stock/cadence/fixtures.js';

// A plain stub, not vi.fn: the backend's answers by path, and the paths asked.
let answer: (path: string) => unknown = () => undefined;
const asked: string[] = [];
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	// eslint-disable-next-line @typescript-eslint/require-await -- async so a throw is a rejection
	apiJSON: async (_event: unknown, method: string, path: string) => {
		asked.push(`${method} ${path}`);
		return answer(path);
	}
}));

const { GET } = await import('./+server.js');
const { APIError } = await import('#lib/server/api.js');

type Event = Parameters<typeof GET>[0];
const event = (symbol: string, signedIn = true) =>
	({
		params: { symbol },
		locals: { session: { auth: signedIn ? { username: 'u' } : null } }
	}) as unknown as Event;

const levels = { x4: null, x3: 41.2, x2: 55.1, extended: 90, veryExtended: null };

/** An Error answer is thrown, as apiJSON does on a non-2xx. */
function backend(cadence: unknown, profile: unknown = { currency: 'USD' }) {
	answer = (path) => {
		const body = path.startsWith('/v1/cadence/zones/') ? cadence : profile;
		if (body instanceof Error) throw body;
		return body;
	};
}

beforeEach(() => {
	asked.length = 0;
	answer = () => undefined;
});

test('a signed-out request gets 401 and reaches no backend', async () => {
	const res = await GET(event('test', false));
	expect(res.status).toBe(401);
	expect(asked).toEqual([]);
});

test('renders the monthly reading as a private PNG', async () => {
	backend(detail({ timeframes: { M: monthly({ priceLevels: levels }) } }));
	const res = await GET(event('test'));
	expect(res.status).toBe(200);
	expect(res.headers.get('content-type')).toBe('image/png');
	expect(res.headers.get('cache-control')).toBe('private, no-store');
	const png = new Uint8Array(await res.arrayBuffer());
	expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
	const dv = new DataView(png.buffer);
	expect([dv.getUint32(16), dv.getUint32(20)]).toEqual([1080, 1350]);
	// The detail is read for the upper-cased symbol, with the session.
	expect(asked[0]).toBe('GET /v1/cadence/zones/TEST');
});

test('still renders when the profile (currency) is unavailable', async () => {
	backend(detail(), new APIError(503, 'down'));
	expect((await GET(event('TEST'))).status).toBe(200);
});

test('404 for a stock with no monthly reading', async () => {
	backend(detail({ status: 'pending', timeframes: {} }));
	expect((await GET(event('TEST'))).status).toBe(404);
	backend(detail({ timeframes: { M: { locked: true } } }));
	expect((await GET(event('TEST'))).status).toBe(404);
});

test('404 for a reading with not enough history, which iOS does not share either', async () => {
	backend(
		detail({
			timeframes: {
				M: monthly({ forming: zone({ zone: 'insufficient', cappedZone: 'insufficient' }) })
			}
		})
	);
	expect((await GET(event('TEST'))).status).toBe(404);
});

test('a backend failure is a 502, an expired session a 401', async () => {
	backend(new APIError(500, 'boom'));
	expect((await GET(event('TEST'))).status).toBe(502);
	backend(new APIError(401, 'expired'));
	expect((await GET(event('TEST'))).status).toBe(401);
});

test('404 for a symbol that is not one', async () => {
	expect((await GET(event('../etc'))).status).toBe(404);
	expect(asked).toEqual([]);
});
