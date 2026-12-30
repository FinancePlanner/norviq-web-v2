import { afterEach, expect, it, vi } from 'vitest';
import { comparisonHref, fetchComparison, parseComparison } from './comparison.js';

afterEach(() => vi.unstubAllGlobals());

it.each([
	[null, []],
	['', []],
	['nvda, amd', ['NVDA', 'AMD']],
	['BRK-B,BRK.B,GOOG', ['BRK.B', 'GOOG']],
	['A,B,C,D', ['A', 'B', 'C']],
	['NVDA,<b>,../me,7203.T', ['NVDA']]
])('reads %j as %j', (raw, want) => {
	expect(parseComparison(raw)).toEqual(want);
});

it('writes an address it can read', () => {
	expect(comparisonHref([])).toBe('/markets/compare');
	const url = new URL(comparisonHref(['BRK.B', 'GOOG']), 'https://norviq.test');
	expect(parseComparison(url.searchParams.get('symbols'))).toEqual(['BRK.B', 'GOOG']);
});

const answers = (response: Response) => {
	const fetched = vi.fn<() => Promise<Response>>(() => Promise.resolve(response));
	vi.stubGlobal('fetch', fetched);
	return fetched;
};

it('names the file after the companies', async () => {
	const fetched = answers(new Response('png', { headers: { 'Content-Type': 'image/png' } }));
	const image = await fetchComparison(['BRK.B', 'GOOG'], 'pt-PT');
	expect(image).toMatchObject({ state: 'ready', file: { name: 'norviq-brkb-goog.png' } });
	expect(fetched).toHaveBeenCalledWith(
		'/markets/share/comparison.png?symbols=BRK.B%2CGOOG&lang=pt-PT',
		expect.anything()
	);
});

it('says which company is not covered', async () => {
	answers(Response.json({ symbol: 'TSM' }, { status: 422 }));
	expect(await fetchComparison(['TSM', 'GOOG'], 'en')).toEqual({ state: 'refused', symbol: 'TSM' });
	answers(Response.json({}, { status: 422 }));
	expect(await fetchComparison(['TSM', 'GOOG'], 'en')).toEqual({ state: 'refused', symbol: '' });
});

it('takes neither an error nor the login page for an image', async () => {
	for (const response of [
		new Response('no', { status: 502 }),
		new Response('<html>', { headers: { 'Content-Type': 'text/html' } }),
		new Response('not json', { status: 422 })
	]) {
		answers(response);
		expect(await fetchComparison(['A', 'B'], 'en')).toEqual({ state: 'failed' });
	}
});
