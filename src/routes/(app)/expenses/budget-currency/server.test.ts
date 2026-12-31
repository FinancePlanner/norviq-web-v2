import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiJSON =
	vi.fn<
		(
			event: unknown,
			method: string,
			path: string,
			body?: unknown,
			opts?: { query?: unknown }
		) => Promise<unknown>
	>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...args: Parameters<typeof apiJSON>) => apiJSON(...args)
}));

const { GET, POST } = await import('./+server.js');

const post = async (body: unknown) =>
	POST({
		request: new Request('http://x/expenses/budget-currency', {
			method: 'POST',
			body: typeof body === 'string' ? body : JSON.stringify(body)
		})
	} as Parameters<typeof POST>[0]);

const snapshot = {
	id: '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b',
	monthStart: '2026-11-01',
	netSalary: 2150.75,
	targetShares: { fundamentals: 0.5, futureYou: 0.35, fun: 0.15 },
	currencyCode: 'USD',
	revision: 4,
	alertsEnabled: false
};
const euros = { month: '2026-11', currency: 'EUR' };
const patches = () => apiJSON.mock.calls.filter(([, method]) => method === 'PATCH');

let rows: unknown[];
let patch: () => Promise<unknown>;
beforeEach(() => {
	rows = [snapshot];
	patch = () => Promise.resolve({});
	apiJSON.mockReset();
	apiJSON.mockImplementation((_, method) => (method === 'PATCH' ? patch() : Promise.resolve(rows)));
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST /expenses/budget-currency', () => {
	it('changes the currency and sends salary and shares back as they were read', async () => {
		expect((await post(euros)).status).toBe(204);
		expect(apiJSON.mock.calls.map(([, ...call]) => call)).toEqual([
			['GET', '/v1/budget/snapshots', undefined, { query: { year: 2026, month: 11 } }],
			[
				'PATCH',
				`/v1/budget/snapshots/${snapshot.id}`,
				{
					monthStart: '2026-11-01',
					netSalary: 2150.75,
					targetShares: { fundamentals: 0.5, futureYou: 0.35, fun: 0.15 },
					currencyCode: 'EUR'
				}
			]
		]);
	});

	it('takes only a month and a three-letter code', async () => {
		for (const body of [
			'x',
			'null',
			{ month: '2026-11' },
			{ ...euros, currency: 'EURO' },
			{ ...euros, currency: 'E1R' },
			{ ...euros, currency: ['EUR'] },
			{ ...euros, month: '' },
			{ ...euros, month: '2026-13' }
		])
			await expect(post(body)).rejects.toMatchObject({ status: 400 });
		expect(apiJSON).not.toHaveBeenCalled();
	});

	it('refuses a budget that is no longer in USD, and a user without one', async () => {
		for (const found of [[{ ...snapshot, currencyCode: 'GBP' }], []]) {
			rows = found;
			await expect(post(euros)).rejects.toMatchObject({ status: 409 });
		}
		expect(patches()).toEqual([]);
	});

	it('is done when the budget is in that currency already, so a lost answer can be sent again', async () => {
		for (const currencyCode of ['EUR', ' eur ']) {
			rows = [{ ...snapshot, currencyCode }];
			expect((await post(euros)).status).toBe(204);
		}
		expect(patches()).toEqual([]);
	});

	it('never writes a budget it could not read in full', async () => {
		for (const missing of ['monthStart', 'netSalary', 'targetShares']) {
			rows = [{ ...snapshot, [missing]: undefined }];
			await expect(post(euros)).rejects.toMatchObject({ status: 502 });
		}
		expect(patches()).toEqual([]);
	});

	it('fails when the budget cannot be read or saved', async () => {
		patch = () => Promise.reject(new Error('down'));
		await expect(post(euros)).rejects.toMatchObject({ status: 502 });
		apiJSON.mockRejectedValue(new Error('down'));
		await expect(post(euros)).rejects.toMatchObject({ status: 502 });
	});
});

describe('GET /expenses/budget-currency', () => {
	const ask = (query: string) => {
		const url = new URL(`http://x/expenses/budget-currency${query}`);
		return Promise.resolve(GET({ url } as Parameters<typeof GET>[0]));
	};
	const get = async (query: string) => (await ask(query)).json();
	const asked = () => apiJSON.mock.calls.map(([, , path, , opts]) => [path, opts?.query]);

	it('answers with the currency of the month asked for', async () => {
		rows = [{ ...snapshot, currencyCode: 'eur' }];
		expect(await get('?month=2026-11')).toEqual({ month: '2026-11', currency: 'EUR' });
		expect(asked()).toEqual([['/v1/budget/snapshots', { year: 2026, month: 11 }]]);
	});

	it('refuses anything but a month', async () => {
		for (const query of ['', '?month=', '?month=2026-13', '?month=2026-1', '?month=x'])
			await expect(ask(query)).rejects.toMatchObject({ status: 400 });
		expect(apiJSON).not.toHaveBeenCalled();
	});

	it('is never stored: it is asked again after a Yes', async () => {
		const { headers } = await ask('?month=2026-11');
		expect(headers.get('cache-control')).toBe('private, no-store');
	});

	it('answers null when the lookup failed, and a null currency without any budget', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		rows = [];
		expect(await get('?month=2026-11')).toEqual({ month: '2026-11', currency: null });
		apiJSON.mockRejectedValue(new Error('down'));
		expect(await get('?month=2026-11')).toBeNull();
	});
});
