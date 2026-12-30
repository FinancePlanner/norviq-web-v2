/** How many companies one comparison image takes. */
export const COMPARISON_MIN = 2;
export const COMPARISON_MAX = 3;

/** US stock symbols, as the backend accepts them. */
const SYMBOL = /^[A-Z]{1,6}(\.[A-Z]{1,2})?$/;

export const comparisonSymbol = (raw: string): string | null => {
	const symbol = raw.trim().toUpperCase().replace('-', '.');
	return SYMBOL.test(symbol) ? symbol : null;
};

/** The companies a page address names, in its order. */
export function parseComparison(raw: string | null): string[] {
	const symbols = (raw ?? '').split(',').flatMap((part) => comparisonSymbol(part) ?? []);
	return [...new Set(symbols)].slice(0, COMPARISON_MAX);
}

/** The page that compares these companies. */
export const comparisonHref = (symbols: string[]) =>
	symbols.length > 0 ? `/markets/compare?symbols=${symbols.join(',')}` : '/markets/compare';

export type ComparisonImage =
	| { state: 'ready'; file: File }
	/** The backend has no complete figures for `symbol` ('' when it does not say). */
	| { state: 'refused'; symbol: string }
	| { state: 'failed' };

/** The image of these companies. The language is in the URL, as for the other cards. */
export async function fetchComparison(
	symbols: string[],
	lang: string,
	signal?: AbortSignal
): Promise<ComparisonImage> {
	const query = new URLSearchParams({ symbols: symbols.join(','), lang });
	try {
		const response = await fetch(`/markets/share/comparison.png?${query}`, { signal });
		if (response.status === 422) {
			const body = await response.json<{ symbol?: unknown }>();
			return { state: 'refused', symbol: typeof body.symbol === 'string' ? body.symbol : '' };
		}
		// A signed-out request is redirected to the login page, which is a 200:
		// only a PNG counts.
		const type = response.headers.get('content-type') ?? '';
		if (!response.ok || !type.startsWith('image/png')) return { state: 'failed' };
		const name = `norviq-${symbols.join('-').toLowerCase().replaceAll('.', '')}.png`;
		return { state: 'ready', file: new File([await response.blob()], name, { type: 'image/png' }) };
	} catch {
		return { state: 'failed' };
	}
}
