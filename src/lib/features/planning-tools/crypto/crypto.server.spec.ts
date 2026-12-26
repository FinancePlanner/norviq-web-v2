import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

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

// A stub backend: one stored holding, and the writes it got. Nothing leaves the process.
let stored = { quantity: 0, averageBuyPrice: 0 };
let writes: Request[] = [];
const ID = '6f1c2b3a-0000-4000-8000-0000000000aa';
vi.mock('#lib/server/guards.js', () => ({ requireFeature: () => Promise.resolve() }));

const { loadCryptoHoldingFormVM, loadCryptoViewModel, parseCryptoCoinRange, submitCryptoHolding } =
	await import('./crypto.server.js');

type Event = Parameters<typeof submitCryptoHolding>[0];

describe('coin chart range', () => {
	it('maps the display key to the backend wire value', () => {
		expect(parseCryptoCoinRange('YTD')).toEqual({ range: 'YTD', wire: 'ytd' });
		expect(parseCryptoCoinRange('ALL')).toEqual({ range: 'ALL', wire: 'all' });
		expect(parseCryptoCoinRange('1W')).toEqual({ range: '1W', wire: '1w' });
	});

	it('still parses the old lowercase query strings', () => {
		expect(parseCryptoCoinRange('3m')).toEqual({ range: '3M', wire: '3m' });
		expect(parseCryptoCoinRange('all')).toEqual({ range: 'ALL', wire: 'all' });
	});

	it('falls back to one year', () => {
		expect(parseCryptoCoinRange(null)).toEqual({ range: '1Y', wire: '1y' });
		expect(parseCryptoCoinRange('1D')).toEqual({ range: '1Y', wire: '1y' });
	});
});

describe('editing a holding', () => {
	const event = (form?: FormData) =>
		({
			request: new Request('https://norviq.test/crypto', { method: 'POST', body: form }),
			getClientAddress: () => '192.0.2.1',
			locals: { session: { accessToken: 'token' } }
		}) as unknown as Event;

	const filled = (quantity: string, price: string) => {
		const form = new FormData();
		form.set('symbol', 'BTCUSD');
		form.set('name', 'Bitcoin & co');
		form.set('quantity', quantity);
		form.set('average_buy_price', price);
		return form;
	};

	beforeEach(() => {
		writes = [];
		vi.stubGlobal('fetch', (input: URL, init?: RequestInit) => {
			const req = new Request(input, init);
			if (req.method !== 'GET') writes.push(req);
			const holding = {
				id: ID.toUpperCase(),
				symbol: 'BTCUSD',
				name: 'Bitcoin & co',
				...stored
			};
			return Promise.resolve(
				Response.json(input.pathname === '/v1/crypto/portfolio' ? [holding] : [])
			);
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each([
		[0.125, '0.125'],
		[0.00005, '0.00005'],
		[0.00001234, '0.00001234'],
		[0.12345678, '0.12345678'],
		[1234.5, '1234.5'],
		[2, '2']
	])('saving the untouched form keeps %d', async (value, text) => {
		stored = { quantity: value, averageBuyPrice: value };
		const vm = await loadCryptoHoldingFormVM(event(), ID);
		expect([vm.quantity, vm.avgCost]).toEqual([text, text]);

		const form = filled(vm.quantity, vm.avgCost);
		const thrown: unknown = await submitCryptoHolding(event(form), ID).catch((e: unknown) => e);
		expect(isRedirect(thrown)).toBe(true);
		// The backend refuses a JSON edit; it reads these form fields (crypto/portfolio.go).
		expect(writes).toHaveLength(1);
		expect(writes[0].method).toBe('PUT');
		expect(new URL(writes[0].url).pathname).toBe(`/v1/crypto/portfolio/${ID}`);
		expect(writes[0].headers.get('content-type')).toBe('application/x-www-form-urlencoded');
		expect(await writes[0].text()).toBe(
			`symbol=BTCUSD&name=Bitcoin+%26+co&quantity=${text}&average_buy_price=${text}`
		);
	});

	it('still adds a holding as JSON', async () => {
		const thrown: unknown = await submitCryptoHolding(event(filled('0.00005', '2')), '').catch(
			(e: unknown) => e
		);
		expect(isRedirect(thrown)).toBe(true);
		expect(writes[0].method).toBe('POST');
		expect(writes[0].headers.get('content-type')).toBe('application/json');
		expect(await writes[0].json()).toEqual({
			symbol: 'BTCUSD',
			name: 'Bitcoin & co',
			quantity: 0.00005,
			averageBuyPrice: 2
		});
	});

	it('reports a refused edit', async () => {
		vi.stubGlobal('fetch', () => Promise.resolve(Response.json({}, { status: 400 })));
		const result = await submitCryptoHolding(event(filled('1', '2')), ID);
		expect(result).toMatchObject({
			status: 400,
			data: { vm: { error: 'Could not update holding.' } }
		});
	});

	// The inputs allow 0 (min="0"), so the server is what refuses it.
	it.each([
		['0', '2', 'Enter a valid quantity.'],
		['-1', '2', 'Enter a valid quantity.'],
		['2', '0', 'Enter a valid average buy price.'],
		['2', '-1', 'Enter a valid average buy price.']
	])('refuses quantity %s at price %s', async (quantity, price, message) => {
		for (const id of ['', ID]) {
			const result = await submitCryptoHolding(event(filled(quantity, price)), id);
			expect(result).toMatchObject({ status: 400, data: { vm: { error: message } } });
		}
		expect(writes).toEqual([]);
	});

	it('leaves the holdings list rounded', async () => {
		stored = { quantity: 0.12345678, averageBuyPrice: 1234.5 };
		const vm = await loadCryptoViewModel(event(), 'portfolio', '/crypto/portfolio');
		expect(vm.holdings[0]).toMatchObject({ quantity: '0.12', avgCost: '$1,234.50' });
	});
});
