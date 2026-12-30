import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock(
	'$app/env/private',
	() =>
		new Proxy<Record<string, string | undefined>>(
			{ PUBLIC_BASE_URL: 'https://www.norviq.org' },
			{
				has: () => true,
				get: (target, key) => (typeof key === 'string' ? target[key] : undefined)
			}
		)
);
vi.mock('#lib/server/api.js', () => ({ apiFetch: vi.fn<typeof apiFetchType>() }));

import type { RequestEvent } from '@sveltejs/kit';
import {
	parseComparisonSlug,
	publicComparisonPath
} from '#lib/features/insights/markets/comparison-path.js';
import type { apiFetch as apiFetchType } from '#lib/server/api.js';
import { apiFetch } from '#lib/server/api.js';
import { loadComparisonPage, serveComparisonImage } from './comparison.server.js';

const mockFetch = vi.mocked(apiFetch);
const answer = {
	symbols: ['NVDA', 'BRK.B'],
	date: 'Close of 29 December 2026',
	note: 'Not financial advice.',
	companies: [
		{ symbol: 'NVDA', name: 'NVIDIA', period: 'to 25 Oct 2026' },
		{ symbol: 'BRK.B', name: 'Berkshire Hathaway', period: 'to 30 Sep 2026' }
	],
	rows: [{ label: 'Revenue', values: ['$361.81B', '$380.00B'] }]
};

function visit(path: string, store = new Map<string, Response>(), isAuthenticated = false) {
	const url = new URL('https://www.norviq.org' + path);
	const headers = new Map<string, string>();
	const locals: { locale?: string; session: unknown } = { session: { isAuthenticated } };
	const cache = {
		match: (r: Request) => Promise.resolve(store.get(r.url)?.clone()),
		put: (r: Request, res: Response) => Promise.resolve(void store.set(r.url, res))
	};
	const event = {
		url,
		params: { slug: decodeURIComponent(url.pathname.split('/')[2]) },
		request: new Request(url),
		locals,
		setHeaders: (h: Record<string, string>) => {
			for (const [k, v] of Object.entries(h)) headers.set(k, v);
		}
	} as unknown as RequestEvent;
	vi.stubGlobal('caches', { default: cache });
	return { event, headers, locals, store };
}

afterEach(() => {
	vi.unstubAllGlobals();
});
beforeEach(() => {
	mockFetch
		.mockReset()
		.mockImplementation(() =>
			Promise.resolve(
				Response.json(answer, { headers: { 'Cache-Control': 'public, max-age=300' } })
			)
		);
});

describe('the address', () => {
	it('goes both ways', () => {
		for (const symbols of [
			['NVDA', 'AMD'],
			['BRK.B', 'V', 'VS']
		])
			expect(parseComparisonSlug(publicComparisonPath(symbols).split('/')[2])).toEqual(symbols);
		expect(publicComparisonPath(['NVDA', 'AMD'], 'pt-PT')).toBe('/compare/nvda-vs-amd?lang=pt-PT');
		expect(parseComparisonSlug('nvda-vs-brk.b.')).toEqual(['NVDA', 'BRK.B']);
	});

	it('refuses what is no comparison', () => {
		for (const slug of [
			'',
			'nvda',
			'nvda-vs-',
			'nvda-vs-nvda',
			'a-vs-b-vs-c-vs-d',
			'../x-vs-y',
			'nvda-vs-amd..',
			'x'.repeat(99)
		])
			expect(parseComparisonSlug(slug), slug).toBeNull();
	});
});

describe('the page', () => {
	it('asks without an account', async () => {
		const { event, headers } = visit('/compare/nvda-vs-brk.b?utm_source=x');
		const vm = await loadComparisonPage(event);
		expect(mockFetch.mock.calls[0][2]).toBe('/v1/public/comparisons/NVDA%2CBRK.B');
		expect(mockFetch.mock.calls[0][4]).toMatchObject({ auth: 'none', query: { lang: 'en' } });
		expect(vm).toMatchObject({
			title: 'NVDA vs BRK.B',
			canonicalURL: 'https://www.norviq.org/compare/nvda-vs-brk.b',
			ogImageURL: 'https://www.norviq.org/compare/nvda-vs-brk.b/og.png',
			imageURL: '/compare/nvda-vs-brk.b/image.png',
			makeOwnURL: '/markets/compare?symbols=NVDA,BRK.B',
			description:
				'NVIDIA, Berkshire Hathaway side by side: market value, revenue, profit and valuation. Close of 29 December 2026.'
		});
		expect(headers.get('Cache-Control')).toContain('s-maxage=300');
	});

	it('stays out of shared caches for a signed-in reader, whose name is in it', async () => {
		const page = visit('/compare/nvda-vs-amd', undefined, true);
		await loadComparisonPage(page.event);
		expect(page.headers.get('Cache-Control')).toBe('private, no-store');
		const missing = visit('/compare/nvda', undefined, true);
		await expect(loadComparisonPage(missing.event)).rejects.toMatchObject({ status: 404 });
		expect(missing.headers.get('Cache-Control')).toBe('private, no-store');
	});

	it('takes its language from the address', async () => {
		const { event, locals } = visit('/compare/nvda-vs-brk.b?lang=pt-PT');
		const vm = await loadComparisonPage(event);
		expect(locals.locale).toBe('pt-PT');
		expect(vm.ogImageURL).toBe('https://www.norviq.org/compare/nvda-vs-brk.b/og.png?lang=pt-PT');
		expect(vm.otherLanguage.href).toBe('/compare/nvda-vs-brk.b');
	});

	it('is a 404 when nobody made it, and a 503 when the backend is away', async () => {
		await expect(loadComparisonPage(visit('/compare/nvda').event)).rejects.toMatchObject({
			status: 404
		});
		expect(mockFetch).not.toHaveBeenCalled();
		mockFetch.mockResolvedValueOnce(new Response('', { status: 404 }));
		await expect(loadComparisonPage(visit('/compare/a-vs-b').event)).rejects.toMatchObject({
			status: 404
		});
		mockFetch.mockRejectedValueOnce(new Error('down'));
		await expect(loadComparisonPage(visit('/compare/a-vs-b').event)).rejects.toMatchObject({
			status: 503
		});
	});
});

it('serves both images from the edge the second time', async () => {
	mockFetch.mockImplementation(() =>
		Promise.resolve(
			new Response('png', {
				headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' }
			})
		)
	);
	const { event, store } = visit('/compare/nvda-vs-amd/og.png');
	const first = await serveComparisonImage(event, 'preview');
	expect(first.headers.get('content-type')).toBe('image/png');
	expect(mockFetch.mock.calls[0][2]).toBe('/v1/public/comparisons/NVDA%2CAMD/image');
	expect(mockFetch.mock.calls[0][4]?.query).toEqual({ lang: 'en', format: 'preview' });
	const again = await serveComparisonImage(
		visit('/compare/nvda-vs-amd/og.png', store).event,
		'preview'
	);
	expect(again.headers.get('X-Norviq-Edge-Cache')).toBe('hit');
	await serveComparisonImage(visit('/compare/nvda-vs-amd/image.png', store).event, 'post');
	expect(mockFetch).toHaveBeenCalledTimes(2);
	expect((await serveComparisonImage(visit('/compare/nvda/og.png').event, 'preview')).status).toBe(
		404
	);
});
