import { loadDictionary } from '#lib/i18n/index.js';
import type { PageLoad } from './$types';

// The page's language is its address's; the layout loads the reader's.
export const load: PageLoad = async ({ data }) => {
	await loadDictionary(data.locale);
	return data;
};
