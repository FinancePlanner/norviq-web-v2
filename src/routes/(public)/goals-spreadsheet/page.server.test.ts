import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sitemapXML } from '#lib/features/public/seo/seo.server.js';

const file = (name: string) => readFileSync(`static/static/downloads/${name}`);

// What the server wrote (cmd/goals-template). A new file there needs a new sum here.
test.each([
	['norviq-goals.xlsx', '9642783a98cc4e3eecef38c1350231592377516fa586856a352e2060d2088565'],
	['norviq-goals-pt.xlsx', '0f3e0ea64ae8357df7dbd1270d52ca861ec493fa928d88541be52d4ff39c39df']
])('%s is the file of the server', (name, sum) => {
	expect(createHash('sha256').update(file(name)).digest('hex')).toBe(sum);
});

test.each(['', '-pt'])('there is a picture of it: goals-spreadsheet%s', (suffix) => {
	expect(existsSync(`static/static/images/goals-spreadsheet${suffix}.webp`)).toBe(true);
});

test('search engines can find the page', async () => {
	const url = new URL('https://www.norviq.org/sitemap.xml');
	const xml = await sitemapXML({ url, request: new Request(url) }, []).text();
	expect(xml).toContain('/goals-spreadsheet</loc>');
});
