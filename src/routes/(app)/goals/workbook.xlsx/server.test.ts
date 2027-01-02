import { isRedirect } from '@sveltejs/kit';
import { beforeEach, expect, test, vi } from 'vitest';

const apiFetch = vi.fn<(...args: unknown[]) => Promise<Response>>();
vi.mock('#lib/server/api.js', () => ({
	apiFetch: (...a: unknown[]) => apiFetch(...a),
	isAPIError: () => false
}));

const { GET } = await import('./+server.js');

const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const bytes = new Uint8Array([80, 75, 3, 4, 0, 255]);
const file = (headers: Record<string, string> = {}, status = 200) =>
	new Response(bytes, { status, headers: { 'Content-Type': TYPE, ...headers } });

const session = {
	mayBeSuperseded: false,
	destroy: vi.fn<() => void>(),
	signOutForRequest: vi.fn<() => void>()
};
const get = async (locale = 'en') =>
	GET({
		url: new URL('http://x/goals/workbook.xlsx'),
		locals: { locale, session }
	} as unknown as Parameters<typeof GET>[0]);
async function redirected(): Promise<string> {
	try {
		await get();
	} catch (thrown) {
		if (isRedirect(thrown)) return `${thrown.status} ${thrown.location}`;
		throw thrown;
	}
	throw new Error('there was no redirect');
}

beforeEach(() => {
	apiFetch.mockReset();
	session.destroy.mockReset();
});

test.each(['en', 'pt-PT'])('passes the file on, in %s', async (locale) => {
	const name = 'attachment; filename="norviq-goals-2027-01.xlsx"';
	apiFetch.mockResolvedValue(file({ 'Content-Disposition': name }));
	const response = await get(locale);
	expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
	expect(Object.fromEntries(response.headers)).toEqual({
		'content-type': TYPE,
		'content-disposition': name,
		'cache-control': 'private, no-store'
	});
	const [, method, path, , options] = apiFetch.mock.calls[0];
	expect([method, path]).toEqual(['GET', '/v1/financial-goals/plan/workbook']);
	expect(options).toMatchObject({ query: { lang: locale } });
});

test('a refused session signs in again, and then sees the goals', async () => {
	apiFetch.mockResolvedValue(file({}, 401));
	expect(await redirected()).toBe('303 /login?next=%2Fgoals');
	expect(session.destroy).toHaveBeenCalledOnce();
});

test.each([429, 500, 503])('without a file (%d) the goals page says so', async (status) => {
	apiFetch.mockResolvedValue(file({}, status));
	expect(await redirected()).toBe('303 /goals?problem=download');
});

test('something else than a spreadsheet is not passed on', async () => {
	apiFetch.mockResolvedValue(file({ 'Content-Type': 'text/html' }));
	expect(await redirected()).toBe('303 /goals?problem=download');
});

test('nor is a lost answer', async () => {
	apiFetch.mockRejectedValue(new TypeError('fetch failed'));
	expect(await redirected()).toBe('303 /goals?problem=download');
});
