import { loadDictionary, normalizeLanguage } from '#lib/i18n/index.js';
import type { LayoutLoad } from './$types';

// The language is the address's, not the reader's as in the layout above. It is
// set here and not in the page, so that the error page has it too.
export const load: LayoutLoad = async ({ url }) => {
	const locale = normalizeLanguage(url.searchParams.get('lang')) ?? 'en';
	await loadDictionary(locale);
	return { locale };
};
