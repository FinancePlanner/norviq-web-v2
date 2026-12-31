import type { RequestEvent } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/env.js', () => ({
	config: () => ({ backendURL: 'http://api.invalid', edgeClientIPKey: '' })
}));

const { loadShareLink, shareScope } = await import('./holdings.server.js');

const event = {
	locals: { locale: 'en', session: { accessToken: 't' } },
	request: new Request('http://x/'),
	getClientAddress: () => ''
} as unknown as RequestEvent;

const ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const OTHER = 'FFFFFFFF-BBBB-CCCC-DDDD-EEEEEEEEEEEE';
const link = (scope: string) => ({
	slug: scope,
	url: 'https://x/p/' + scope,
	scope,
	createdAt: ''
});

afterEach(() => vi.unstubAllGlobals());

describe('the share link of the portfolio in the address', () => {
	it('is found whatever the case of its id', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn<() => Promise<Response>>(() =>
				Promise.resolve(Response.json([link(ID.toUpperCase()), link(OTHER)]))
			)
		);
		const vm = await loadShareLink(event, shareScope(ID));
		expect(vm.url).toBe('https://x/p/' + ID.toUpperCase());
		expect(vm.others.map((o) => o.scope)).toEqual([OTHER]);
	});
});
