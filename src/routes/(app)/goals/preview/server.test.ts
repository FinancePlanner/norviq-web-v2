import { beforeEach, describe, expect, test, vi } from 'vitest';
import short from '#lib/features/dashboard/goals/__fixtures__/short.json';

class FakeAPIError extends Error {
	constructor(
		public status: number,
		public reason: string,
		public code?: string
	) {
		super(reason);
	}
}
const apiJSON = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...a: unknown[]) => apiJSON(...a),
	isAPIError: (e: unknown) => e instanceof FakeAPIError
}));

const { POST } = await import('./+server.js');

async function post(body: string, headers: Record<string, string> = {}) {
	const request = new Request('http://x/goals/preview', { method: 'POST', body, headers });
	const res = await POST({ request } as unknown as Parameters<typeof POST>[0]);
	return { status: res.status, body: await res.json<Record<string, unknown>>() };
}

beforeEach(() => {
	apiJSON.mockReset();
});

describe('POST /goals/preview', () => {
	test('passes on the settings and goals only', async () => {
		apiJSON.mockResolvedValue(short);
		const input = { settings: { extraPerMonth: 40 }, goals: [], other: 1 };
		expect(await post(JSON.stringify(input))).toEqual({ status: 200, body: short });
		expect(apiJSON.mock.calls[0].slice(1)).toEqual([
			'POST',
			'/v1/financial-goals/plan/preview',
			{ settings: { extraPerMonth: 40 }, goals: [] }
		]);
	});

	test.each(['', 'nope', 'null', '[]', '3', '"text"'])('refuses the body %j', async (body) => {
		const res = await post(body);
		expect(res.status).toBe(400);
		expect(res.body.problem).toBeTruthy();
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test('measures the body that was read', async () => {
		// Two bytes a character: under the limit in characters, over it in bytes.
		const res = await post(JSON.stringify({ goals: 'é'.repeat(6000) }));
		expect(res.status).toBe(413);
		expect(res.body.problem).toBeTruthy();
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test('refuses a large Content-Length', async () => {
		expect((await post('{}', { 'Content-Length': '20000' })).status).toBe(413);
		expect(apiJSON).not.toHaveBeenCalled();
	});

	test.each([
		[new FakeAPIError(401, 'Unauthorized'), 401, 'Your session expired. Sign in and try again.'],
		[
			new FakeAPIError(422, 'Target date must be in the future'),
			422,
			'Target date must be in the future'
		],
		[
			new FakeAPIError(400, "Value was not of type 'Double' at path 'settings'."),
			400,
			'Could not work out the new figures. Try again.'
		],
		[new FakeAPIError(409, ''), 409, 'Your plan changed. Here are the new figures.'],
		[
			new FakeAPIError(500, 'Internal Server Error'),
			500,
			'Could not work out the new figures. Try again.'
		],
		[new TypeError('fetch failed'), 502, 'Could not work out the new figures. Try again.']
	])('answers %s as JSON', async (error, status, problem) => {
		apiJSON.mockRejectedValue(error);
		const res = await post('{}');
		expect(res.status).toBe(status);
		expect(res.body.problem).toBe(problem);
	});
});
