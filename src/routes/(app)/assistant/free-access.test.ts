import { expect, test } from 'vitest';

// Every account gets free Q requests; the API counts them and refuses the rest
// with quota_exhausted. A plan gate in one of these routes would lock free
// accounts out before the API is asked, as it did until 2026-12.
const sources = import.meta.glob<string>('./**/+{page.server,server}.ts', {
	query: '?raw',
	import: 'default',
	eager: true
});

test('no Q route has a plan gate of its own', () => {
	expect(Object.keys(sources).length).toBeGreaterThan(8);
	for (const [path, source] of Object.entries(sources))
		expect(source, path).not.toMatch(/requireFeature|requirePro/);
});
