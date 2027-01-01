// What a holding can be. The names are ids of the dictionary.

/** The ones a new holding can have. */
export const NEW_CATEGORIES = ['stock', 'etf', 'crypto'];

const NAMES = new Map([
	['stock', 'Stock'],
	['etf', 'ETF'],
	['mutual_fund', 'Mutual fund'],
	['crypto', 'Crypto'],
	['cash', 'Cash'],
	['bond', 'Bond'],
	['real_estate', 'Real estate / REIT'],
	['commodity', 'Commodity']
]);

/** One that is newer than this page goes by its own word: "Private equity". */
export function categoryName(category = ''): string {
	const words = category.replaceAll('_', ' ');
	return NAMES.get(category) ?? words.charAt(0).toUpperCase() + words.slice(1);
}

/** The choices of a form, with the category a holding is stored under among them. */
export const categoryOptions = (selected: string, stored = '') =>
	[...new Set([...NEW_CATEGORIES, stored])].filter(Boolean).map((value) => ({
		value,
		label: categoryName(value),
		selected: value === selected
	}));
