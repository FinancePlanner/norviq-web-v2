import { loadDictionary } from '#lib/i18n/index.js';
import type { LayoutLoad } from './$types';

// Before the first render, so hydration sees the same text as the server.
export const load: LayoutLoad = async ({ data }) => {
	await loadDictionary(data.locale);
	return data;
};
