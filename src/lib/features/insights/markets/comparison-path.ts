import { COMPARISON_MAX, COMPARISON_MIN, comparisonSymbol } from './comparison.js';

const BETWEEN = '-vs-';

/** The page that anyone can open: "/compare/nvda-vs-amd". English has no query. */
export const publicComparisonPath = (symbols: string[], lang = 'en') =>
	`/compare/${symbols.join(BETWEEN).toLowerCase()}${lang === 'pt-PT' ? '?lang=pt-PT' : ''}`;

/** The companies such a page's address names, or null when it names none. */
export function parseComparisonSlug(slug: string): string[] | null {
	if (slug.length > 60) return null;
	// A link at the end of a sentence may bring its full stop along.
	const symbols = slug.toLowerCase().replace(/\.$/, '').split(BETWEEN).map(comparisonSymbol);
	const known = symbols.filter((s) => s !== null);
	return known.length === symbols.length &&
		known.length >= COMPARISON_MIN &&
		known.length <= COMPARISON_MAX &&
		new Set(known).size === known.length
		? known
		: null;
}
