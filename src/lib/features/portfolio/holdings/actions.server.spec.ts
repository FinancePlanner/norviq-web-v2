import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	fetch: vi.fn<(e: unknown, method: string, path: string) => Promise<Response>>(),
	/** The holdings by id; one that is not here does not load. */
	stocks: {} as Record<string, unknown>
}));
vi.mock('#lib/server/api.js', () => ({
	apiFetch: api.fetch,
	apiJSON: vi.fn<(e: unknown, method: string, path: string) => Promise<unknown>>((_e, _m, path) => {
		if (path === '/v1/targets') return Promise.resolve([]);
		const held = api.stocks[path.replace('/v1/stocks/id/', '')];
		return held ? Promise.resolve(held) : Promise.reject(new Error(path));
	})
}));
vi.mock('#lib/server/app-context.js', () => ({
	loadBillingContext: vi.fn<() => Promise<unknown>>().mockResolvedValue({})
}));
vi.mock('#lib/billing.js', () => ({
	Feature: { TargetAlerts: 'alerts' },
	isFeatureAvailable: () => true,
	isPro: () => true
}));

const actions = await import('./actions.server.js');

const ID = '00000000-0000-0000-0000-0000000000aa';
const SECOND = '22222222-2222-2222-2222-222222222222';
const MAIN = '11111111-1111-1111-1111-111111111111';
const stock = {
	id: ID,
	symbol: 'VTI',
	shares: 10,
	buyPrice: 90,
	buyDate: '2026-01-02',
	category: 'etf',
	portfolioListId: MAIN,
	createdAt: '2026-01-02T00:00:00Z'
};
const PILOT = { reason: 'Managed by a pilot follow.' };

const event = (query: string, fields?: Record<string, string>) =>
	({
		url: new URL('http://x/portfolio/positions/' + ID + query),
		request: new Request('http://x/', {
			method: 'POST',
			body: new URLSearchParams(fields ?? {}),
			headers: { 'content-type': 'application/x-www-form-urlencoded' }
		}),
		locals: {}
	}) as unknown as RequestEvent;

const edit = {
	symbol: 'VTI',
	category: 'etf',
	shares: '10',
	buy_price: '90',
	buy_date: '2026-01-02'
};
const sell = { shares: '1', sell_price: '100', sell_date: '2026-01-03', max_shares: '10' };
const alert = { target_price: '120', direction: 'above' };

beforeEach(() => {
	api.stocks = { [ID]: stock };
	api.fetch.mockReset();
	api.fetch.mockImplementation((_e, method, path) =>
		Promise.resolve(
			method === 'DELETE'
				? new Response(null, { status: 204 })
				: // A sell answers 200; a new target 201.
					Response.json({ id: ID }, { status: path === '/v1/targets' ? 201 : 200 })
		)
	);
});

const answer = async (res: Promise<Response>) =>
	(await res).json<{
		redirect?: string;
		form?: { portfolioID?: string; error: string };
	}>();

/** Each change, asked with the portfolio and the range on screen. */
const changes: [string, (portfolio: string, range: string) => Promise<Response>][] = [
	[
		'edit',
		(portfolio, range) =>
			actions.updatePosition(event('', { ...edit, return_portfolio: portfolio, range }), ID)
	],
	[
		'sell',
		(portfolio, range) =>
			actions.sellPosition(event('', { ...sell, return_portfolio: portfolio, range }), ID)
	],
	[
		'alert',
		(portfolio, range) =>
			actions.saveAlert(event('', { ...alert, return_portfolio: portfolio, range }), ID)
	],
	[
		'delete',
		(portfolio, range) =>
			actions.deletePosition(event('?' + new URLSearchParams({ portfolio, range }).toString()), ID)
	],
	[
		'remove alert',
		(portfolio, range) =>
			actions.deleteTargetAlert(
				event('?' + new URLSearchParams({ portfolio, range }).toString()),
				ID
			)
	]
];

describe.each(changes)('after %s', (_name, change) => {
	it.each([
		[SECOND, '1Y', `/portfolio?portfolio=${SECOND}&range=1Y`],
		['', '1Y', '/portfolio?range=1Y'],
		// Only an id is taken, never an address.
		['https://example.com/', '1M', '/portfolio'],
		[`${SECOND}&next=//example.com`, '1M', '/portfolio']
	])('goes back to portfolio "%s"', async (portfolio, range, to) => {
		expect((await answer(change(portfolio, range))).redirect).toBe(to);
	});
});

describe('a change the API does not answer', () => {
	const unsure = (what: string) =>
		`No answer from Norviq. This may have been saved: check your ${what} before you try again.`;
	const run = (name: string) => changes.find(([n]) => n === name)![1]('', '1M');
	beforeEach(() => {
		api.fetch.mockRejectedValue(new TypeError('offline'));
	});

	it.each([
		['edit', unsure('holdings')],
		['sell', unsure('holdings')],
		['alert', unsure('alerts')]
	])('may be saved: the form of %s says so', async (name, error) => {
		expect((await answer(run(name))).form).toMatchObject({ error });
	});

	it.each([
		['edit', 200, unsure('holdings')],
		['sell', 200, unsure('holdings')],
		['alert', 201, unsure('alerts')]
	])('may be saved too when the answer to %s is empty', async (name, status, error) => {
		api.fetch.mockResolvedValue(new Response('', { status }));
		expect((await answer(run(name))).form).toMatchObject({ error });
	});

	it.each(['delete', 'remove alert'])('may be done: %s is not called refused', async (name) => {
		expect((await run(name)).status).toBe(504);
	});
});

describe('the panels keep the portfolio', () => {
	it.each([
		['edit', actions.editForm],
		['sell', actions.sellForm],
		['alert', actions.alertForm]
	] as const)('as the %s panel opens', async (_name, open) => {
		expect((await answer(open(event('?portfolio=' + SECOND), ID))).form?.portfolioID).toBe(SECOND);
	});

	it.each(changes.slice(0, 3))('when %s is refused', async (_name, change) => {
		api.fetch.mockImplementation(() => Promise.resolve(new Response(null, { status: 500 })));
		const { form } = await answer(change(SECOND, '1M'));
		expect(form?.error).not.toBe('');
		expect(form?.portfolioID).toBe(SECOND);
	});

	it.each([
		[
			'edit',
			() => actions.updatePosition(event('', { ...edit, shares: '', return_portfolio: SECOND }), ID)
		],
		[
			'sell',
			() => actions.sellPosition(event('', { ...sell, shares: '', return_portfolio: SECOND }), ID)
		],
		[
			'alert',
			() =>
				actions.saveAlert(event('', { ...alert, target_price: '', return_portfolio: SECOND }), ID)
		]
	])('when the %s form is wrong', async (_name, submit) => {
		expect((await answer(submit())).form?.portfolioID).toBe(SECOND);
	});

	it('when a pilot’s position cannot be deleted', async () => {
		api.fetch.mockImplementation(() => Promise.resolve(Response.json(PILOT, { status: 409 })));
		const { form } = await answer(actions.deletePosition(event('?portfolio=' + SECOND), ID));
		expect(form?.error).not.toBe('');
		expect(form?.portfolioID).toBe(SECOND);
	});
});

/** The change sent to the API, or undefined when nothing was. */
const sent = () => {
	const call = api.fetch.mock.calls.find((c) => c[1] === 'PUT') as unknown[] | undefined;
	return call && (JSON.parse(call[3] as string) as Record<string, unknown>);
};

describe('an edit stays in the holding’s own portfolio', () => {
	const THIRD = '33333333-3333-3333-3333-333333333333';

	it.each([
		['the address names it', { return_portfolio: SECOND }],
		['the address names none', {}],
		['the address names another', { return_portfolio: THIRD }],
		['the form carries another', { portfolio: THIRD }]
	])('when %s', async (_name, fields) => {
		api.stocks = { [ID]: { ...stock, portfolioListId: SECOND.toUpperCase() } };
		expect(
			await answer(actions.updatePosition(event('', { ...edit, ...fields }), ID))
		).toHaveProperty('redirect');
		expect(sent()).toMatchObject({ symbol: 'VTI', portfolioListId: SECOND });
	});

	it('when the default one holds the same stock', async () => {
		const other = '00000000-0000-0000-0000-0000000000bb';
		api.stocks = {
			[ID]: { ...stock, portfolioListId: MAIN },
			[other]: { ...stock, id: other, portfolioListId: SECOND }
		};
		await actions.updatePosition(event('', edit), other);
		expect(sent()).toHaveProperty('portfolioListId', SECOND);
		api.fetch.mockClear();
		await actions.updatePosition(event('', { ...edit, return_portfolio: SECOND }), ID);
		expect(sent()).toHaveProperty('portfolioListId', MAIN);
	});

	it.each([
		['the holding does not load', {}],
		['its portfolio is not in the answer', { [ID]: { ...stock, portfolioListId: undefined } }],
		['its portfolio is no id', { [ID]: { ...stock, portfolioListId: 'default' } }]
	])('or is not saved, when %s', async (_name, stocks) => {
		api.stocks = stocks;
		const { form, redirect } = await answer(
			actions.updatePosition(event('', { ...edit, notes: 'typed' }), ID)
		);
		expect(redirect).toBeUndefined();
		expect(form).toMatchObject({
			error: 'Failed to update position. Check your connection and try again.',
			notes: 'typed'
		});
		expect(sent()).toBeUndefined();
	});
});

// The API reads a change without notes as one that has none.
it('clears notes that were emptied', async () => {
	api.stocks = { [ID]: { ...stock, notes: 'Bought for the long run' } };
	const saved = await answer(actions.updatePosition(event('', { ...edit, notes: ' ' }), ID));
	expect(saved).toHaveProperty('redirect');
	expect(sent()).toHaveProperty('symbol', 'VTI');
	expect(sent()).not.toHaveProperty('notes');
});

describe('the category of an edited holding', () => {
	const save = (stored: string, category: string) => {
		api.stocks = { [ID]: { ...stock, category: stored } };
		return answer(actions.updatePosition(event('', { ...edit, category, notes: 'new' }), ID));
	};

	it.each([
		['bond', 'bond'],
		['mutual_fund', 'mutual_fund'],
		// Newer than this page.
		['private_equity', 'private_equity'],
		['bond', 'etf'],
		['stock', 'stock']
	])('is what was chosen (stored %s, chosen %s)', async (stored, chosen) => {
		expect(await save(stored, chosen)).toHaveProperty('redirect');
		expect(sent()).toMatchObject({ category: chosen, notes: 'new' });
	});

	it('is one of the three or the stored one', async () => {
		for (const category of ['commodity', '']) {
			const { form } = await save('bond', category);
			expect(form).toMatchObject({ error: 'Choose a valid category.', category });
		}
		expect(sent()).toBeUndefined();
	});

	it('is one of the three for a new holding', async () => {
		const { form } = await answer(actions.createPosition(event('', { ...edit, category: 'bond' })));
		expect(form?.error).toBe('Choose a valid category.');
		expect(api.fetch).not.toHaveBeenCalled();
	});
});

describe('the figures in the forms', () => {
	it.each([
		[12.3456, '12.3456'],
		[0.0031, '0.0031'],
		[210, '210'],
		[1e-7, '0.0000001']
	])('are the stored ones, in full (%d)', async (value, text) => {
		api.stocks = { [ID]: { ...stock, shares: value, buyPrice: value } };
		const { form } = await answer(actions.editForm(event(''), ID));
		expect(form).toMatchObject({ shares: text, buyPrice: text });
		expect((await answer(actions.sellForm(event(''), ID))).form).toMatchObject({
			shares: text,
			maxShares: text
		});
		// Saved as it opened, nothing but the notes has changed.
		const { shares, buyPrice } = form as unknown as { shares: string; buyPrice: string };
		await actions.updatePosition(
			event('', { ...edit, shares, buy_price: buyPrice, notes: 'new' }),
			ID
		);
		expect(sent()).toMatchObject({ shares: value, buyPrice: value, notes: 'new' });
	});
});

describe('a change the API does not answer', () => {
	const maybe =
		'No answer from Norviq. This may have been saved: check your holdings before you try again.';
	const add = { ...edit, portfolio: SECOND };
	const submit = {
		add: () => actions.createPosition(event('', add)),
		sell: () => actions.sellPosition(event('', sell), ID),
		edit: () => actions.updatePosition(event('', edit), ID)
	};
	const error = async (name: keyof typeof submit) => (await answer(submit[name]())).form?.error;

	it.each(['add', 'edit', 'sell'] as const)('may have been saved: %s', async (name) => {
		api.fetch.mockRejectedValue(new TypeError('offline'));
		expect(await error(name)).toBe(maybe);
	});

	it.each(['add', 'sell'] as const)('nor one without the confirmation: %s', async (name) => {
		// Accepted, and the answer lost on the way.
		api.fetch.mockResolvedValue(new Response(null, { status: name === 'add' ? 204 : 200 }));
		expect(await error(name)).toBe(maybe);
	});

	it('was not saved when the API says so', async () => {
		api.fetch.mockResolvedValue(new Response(null, { status: 500 }));
		expect(await error('add')).toBe('Failed to create position (HTTP 500).');
		expect(await error('sell')).toBe('Failed to sell shares (HTTP 500).');
		expect(await error('edit')).toBe('Failed to update position (HTTP 500).');
	});
});
