import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch =
	vi.fn<(event: unknown, method: string, path: string, body?: string) => Promise<Response>>();
vi.mock('#lib/server/api.js', () => ({
	apiFetch: (...args: Parameters<typeof apiFetch>) => apiFetch(...args),
	apiJSON: async (...args: Parameters<typeof apiFetch>) => {
		const res = await apiFetch(...args);
		if (!res.ok) throw new Error(`status ${res.status}`);
		return res.json();
	}
}));

const { GET, POST } = await import('./+server.js');

const spend = {
	title: 'Groceries',
	amount: '12,30',
	pillar: 'fundamentals',
	occurred_on: '2026-12-20'
};
const plain = {
	title: 'Groceries',
	amount: 12.3,
	pillar: 'fundamentals',
	occurredOn: '2026-12-20',
	splitMode: 'personal',
	userSharePercent: 100
};
const CATEGORY = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

/** Posts the form and returns what the backend was sent. */
async function sent(extra: Record<string, string> = {}): Promise<unknown> {
	const body = new FormData();
	for (const [k, v] of Object.entries({ ...spend, ...extra })) body.set(k, v);
	const res = await POST({
		request: new Request('http://x/dashboard/quick-expense', { method: 'POST', body })
	} as Parameters<typeof POST>[0]);
	expect(res.status).toBe(204);
	return JSON.parse(apiFetch.mock.calls[0][3] ?? '');
}

beforeEach(() => {
	apiFetch.mockReset();
	apiFetch.mockResolvedValue(new Response('{}', { status: 201 }));
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('POST /dashboard/quick-expense', () => {
	it('sends the same body as before without a scan', async () => {
		expect(await sent()).toEqual(plain);
	});

	it('sends the same body when the extra fields are empty', async () => {
		expect(await sent({ category_id: '', receipt_source: '', notes: '  ' })).toEqual(plain);
	});

	it('forwards the category, the receipt and the notes', async () => {
		expect(
			await sent({
				category_id: CATEGORY,
				receipt_source: 'qr',
				receipt_currency: 'EUR',
				receipt_total: '12.3',
				receipt_vat_total: '2.3',
				notes: '2 × Milk 1.98\r\nBread 1.20'
			})
		).toEqual({
			...plain,
			categoryId: CATEGORY,
			receiptMetadata: { source: 'qr', currency: 'EUR', total: 12.3, vatTotal: 2.3 },
			notes: '2 × Milk 1.98\nBread 1.20'
		});
	});

	it('drops a category that is not a UUID', async () => {
		expect(await sent({ category_id: 'groceries' })).toEqual(plain);
	});
});

describe('GET /dashboard/quick-expense', () => {
	it('answers with this month’s budget currency, and null when the lookup failed', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') });
		const get = async () => (await GET({} as Parameters<typeof GET>[0])).json();
		apiFetch.mockResolvedValueOnce(
			Response.json([{ monthStart: '2026-12-01', currencyCode: 'EUR' }])
		);
		expect(await get()).toEqual({ month: '2026-12', currency: 'EUR' });
		// No budget for the month, nor for any other.
		apiFetch.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([]));
		expect(await get()).toEqual({ month: '2026-12', currency: null });
		apiFetch.mockResolvedValueOnce(new Response('down', { status: 503 }));
		expect(await get()).toBeNull();
		apiFetch.mockRejectedValueOnce(new Error('no connection'));
		expect(await get()).toBeNull();
		vi.useRealTimers();
	});
});
