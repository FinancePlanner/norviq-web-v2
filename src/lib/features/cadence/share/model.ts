// Sharing a set of Cadence readings: which stocks, the text of each post and
// the image URLs. The backend writes the lines and draws the images; private
// lines (the user's own position) stay out of a text until switched on.

export const MAX_SHARE_STOCKS = 10;
const MAX_SYMBOL_LENGTH = 32;

export const SHARE_SHAPES = ['wide', 'portrait'] as const;
export type ShareShape = (typeof SHARE_SHAPES)[number];

/** The private lines a user can add, in the order the backend prints them. */
export const PRIVATE_KINDS = ['amount', 'share', 'averagePrice'] as const;
export type PrivateKind = (typeof PRIVATE_KINDS)[number];

export interface ShareLine {
	kind: string;
	text: string;
	private: boolean;
}

export interface ShareItem {
	symbol: string;
	name: string | null;
	lines: ShareLine[];
}

export interface ShareSet {
	items: ShareItem[];
	skipped: { symbol: string; reason: string }[];
}

/** `?symbols=` as the backend reads it: upper case, no duplicates, at most 10. */
export function parseSymbols(raw: string | null | undefined): string[] {
	const symbols = (raw ?? '')
		.split(',')
		.map((s) => s.trim().toUpperCase())
		.filter((s) => s !== '' && s.length <= MAX_SYMBOL_LENGTH);
	return [...new Set(symbols)].slice(0, MAX_SHARE_STOCKS);
}

const list = (symbols: string[]) => symbols.map(encodeURIComponent).join(',');

export const shareHref = (symbols: string[]) => `/cadence/share?symbols=${list(symbols)}`;
export const pickHref = (symbols: string[]) => `/cadence?pick=${list(symbols)}`;

/** Shape and language are in the URL, so a cached image never answers for another. */
export const stockImageURL = (symbol: string, shape: ShareShape, lang: string) =>
	`/cadence/share/stocks/${encodeURIComponent(symbol)}.png?shape=${shape}&lang=${encodeURIComponent(lang)}`;

export const overviewImageURL = (symbols: string[], shape: ShareShape, lang: string) =>
	`/cadence/share/overview.png?symbols=${list(symbols)}&shape=${shape}&lang=${encodeURIComponent(lang)}`;

export const imageFileName = (name: string) =>
	`norviq-cadence-${name.toLowerCase().replace(/[^a-z0-9.-]/g, '-')}.png`;

/** The private kinds any of the posts can show: a switch for nothing is noise. */
export const offeredKinds = (items: ShareItem[]): PrivateKind[] =>
	PRIVATE_KINDS.filter((kind) =>
		items.some((i) => i.lines.some((l) => l.private && l.kind === kind))
	);

/** A post before any edit: the public lines, numbered when it is one of several. */
export function firstText(item: ShareItem, position: number, total: number): string {
	const text = item.lines
		.filter((l) => !l.private)
		.map((l) => l.text)
		.join('\n');
	return total > 1 ? `${position}. ${text}` : text;
}

/** "Amount invested:", which finds the line again after its figure was edited. */
const label = (text: string) => {
	const colon = text.indexOf(':');
	return colon < 0 ? text : text.slice(0, colon + 1);
};

/**
 * `text` with one private line added or removed. Everything the user typed
 * stays: the line goes after the nearest earlier line still in the text.
 */
export function withPrivateLine(
	text: string,
	item: ShareItem,
	kind: PrivateKind,
	on: boolean
): string {
	const at = item.lines.findIndex((l) => l.private && l.kind === kind);
	if (at < 0) return text;
	const line = item.lines[at].text;
	const rows = text.split('\n').filter((r) => !r.trimStart().startsWith(label(line)));
	if (!on) return rows.join('\n');
	let after = -1;
	for (let i = at - 1; i >= 0 && after < 0; i--) {
		const earlier = item.lines[i];
		after = rows.findIndex((r) =>
			earlier.private ? r.trimStart().startsWith(label(earlier.text)) : r.endsWith(earlier.text)
		);
	}
	rows.splice(after < 0 ? rows.length : after + 1, 0, line);
	return rows.join('\n');
}
