import { expect, it } from 'vitest';
import { composerLinks } from './share-links.js';

it('opens each composer with the text, escaped', () => {
	const links = Object.fromEntries(
		composerLinks('$NVDA vs $BRK.B', '/compare/nvda-vs-brk.b').map(({ name, href }) => [
			name,
			new URL(href)
		])
	);
	expect(Object.keys(links)).toEqual(['X', 'LinkedIn', 'Reddit', 'WhatsApp']);
	const site = (source: string) =>
		`https://www.norviq.org/compare/nvda-vs-brk.b?utm_source=${source}&utm_medium=share`;
	expect(links.X.searchParams.get('text')).toBe('$NVDA vs $BRK.B');
	expect(links.X.searchParams.get('url')).toBe(site('x'));
	expect(links.LinkedIn.searchParams.get('text')).toBe('$NVDA vs $BRK.B ' + site('linkedin'));
	expect(links.Reddit.searchParams.get('title')).toBe('$NVDA vs $BRK.B');
	expect(links.WhatsApp.searchParams.get('text')).toBe('$NVDA vs $BRK.B ' + site('whatsapp'));
});
