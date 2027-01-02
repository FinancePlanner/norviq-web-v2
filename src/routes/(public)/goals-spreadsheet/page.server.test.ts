import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sitemapXML } from '#lib/features/public/seo/seo.server.js';

const file = (name: string) => readFileSync(`static/static/downloads/${name}`);

// What the server wrote (cmd/goals-template). A new file there needs a new sum here.
test.each([
	['norviq-goals.xlsx', '0f3dd8c0df49e0e43043fed79fee7f1728b9af0d07e08325fd1e95ab98649eda'],
	['norviq-goals-pt.xlsx', '020cf855b54170b819e926fbeb8dbbbb3649a0e1098b76c95b0fe85a6751af4c']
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
