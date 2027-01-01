import { afterEach, describe, expect, it, vi } from 'vitest';
import { siteAnswers } from './site-answers.js';

const ask = (answer: (init: RequestInit) => Promise<Response>) => {
	const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>((_url, init) =>
		answer(init)
	);
	vi.stubGlobal('fetch', fetched);
	return fetched;
};
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('whether the site answers', () => {
	it('does when a small file of it comes, asked for past every cache', async () => {
		const fetched = ask(() => Promise.resolve(new Response(null)));
		expect(await siteAnswers()).toBe(true);
		expect(fetched).toHaveBeenCalledTimes(1);
		// Not a GET: the service worker may answer those from its cache.
		expect(fetched).toHaveBeenCalledWith(
			'/robots.txt',
			expect.objectContaining({ method: 'HEAD', cache: 'no-store' })
		);
	});

	it.each([404, 502, 503])('does not with a %i', async (status) => {
		ask(() => Promise.resolve(new Response(null, { status })));
		expect(await siteAnswers()).toBe(false);
	});

	it('does not without a connection', async () => {
		ask(() => Promise.reject(new TypeError('offline')));
		expect(await siteAnswers()).toBe(false);
	});

	it('does not when nothing comes within five seconds', async () => {
		const given = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(given.signal);
		ask(
			({ signal }) =>
				new Promise((_resolve, reject) => {
					signal!.addEventListener('abort', () => reject(signal!.reason as Error));
				})
		);
		const answered = siteAnswers();
		expect(timeout).toHaveBeenCalledWith(5000);
		given.abort(new DOMException('', 'TimeoutError'));
		expect(await answered).toBe(false);
	});
});
