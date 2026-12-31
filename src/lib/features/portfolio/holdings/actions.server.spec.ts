import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	fetch: vi.fn<(e: unknown, method: string, path: string) => Promise<Response>>()
}));
vi.mock('#lib/server/api.js', () => ({
	apiFetch: api.fetch,
	apiJSON: vi.fn<(e: unknown, method: string, path: string) => Promise<unknown>>((_e, _m, path) =>
		Promise.resolve(
			path === '/v1/targets'
				? []
				: {
						id: '00000000-0000-0000-0000-0000000000aa',
						symbol: 'VTI',
						shares: 10,
						buyPrice: 90,
						buyDate: '2026-01-02',
						category: 'etf',
						createdAt: '2026-01-02T00:00:00Z'
					}
		)
	)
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

// `portfolio` is the add form's field, and it goes into the request to the API.
it('keeps the portfolio to return to out of the change sent', async () => {
	await actions.updatePosition(event('', { ...edit, return_portfolio: SECOND }), ID);
	const sent = api.fetch.mock.calls.find((c) => c[1] === 'PUT')! as unknown[];
	expect(JSON.parse(sent[3] as string)).not.toHaveProperty('portfolioListId');
});
