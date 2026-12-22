import { beforeEach, expect, test, vi } from 'vitest';
import { zone } from '#lib/features/stock/cadence/fixtures.js';

// A plain stub: the backend's answer, and the requests made.
let answer: () => unknown = () => undefined;
const asked: string[] = [];
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<typeof import('#lib/server/api.js')>()),
	// eslint-disable-next-line @typescript-eslint/require-await -- async so a throw is a rejection
	apiJSON: async (_event: unknown, method: string, path: string) => {
		asked.push(`${method} ${path}`);
		const body = answer();
		if (body instanceof Error) throw body;
		return body;
	}
}));

const { loadCadenceZones } = await import('./load.server.js');
const { APIError } = await import('#lib/server/api.js');

type Event = Parameters<typeof loadCadenceZones>[0];
const event = {} as Event;

beforeEach(() => {
	asked.length = 0;
	answer = () => undefined;
});

test('reads the one list asked for', async () => {
	answer = () => [
		{ symbol: 'AAA', status: 'ready', confirmed: null, forming: zone({ cappedZone: 'x3' }) }
	];
	const vm = await loadCadenceZones(event, 'watchlist');
	expect(asked).toEqual(['GET /v1/cadence/zones?scope=watchlist']);
	expect(vm.state).toBe('ok');
	expect(vm.model?.sections.map((s) => s.kind)).toEqual(['x3']);
});

test('an empty list is ok and empty', async () => {
	answer = () => [];
	const vm = await loadCadenceZones(event, 'holdings');
	expect(vm.state).toBe('ok');
	expect(vm.model?.isEmpty).toBe(true);
});

test('a 404 means Cadence is off for this account, not an error', async () => {
	answer = () => new APIError(404, 'Not Found');
	const vm = await loadCadenceZones(event, 'holdings');
	expect(vm.state).toBe('off');
	expect(vm.model).toBeNull();
});

test('any other failure is the error state', async () => {
	answer = () => new APIError(503, 'down');
	expect((await loadCadenceZones(event, 'holdings')).state).toBe('error');
	answer = () => new Error('network');
	expect((await loadCadenceZones(event, 'holdings')).state).toBe('error');
});

test('a body that is not a list is the error state', async () => {
	answer = () => ({ items: [] });
	expect((await loadCadenceZones(event, 'holdings')).state).toBe('error');
	answer = () => [{ status: 'ready' }];
	expect((await loadCadenceZones(event, 'holdings')).state).toBe('error');
});
