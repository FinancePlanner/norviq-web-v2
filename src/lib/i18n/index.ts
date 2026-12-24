// Port of norviq-web internal/i18n. Message ids are the English source
// strings (go-i18n style), so `t('Holdings')` reads the same as the templ
// `i18n.T(ctx, "Holdings")` it replaces. An id with no translation falls back
// to itself, which is the English text.
//
// pt-PT.json is large, so only readers of Portuguese download it: the root
// +layout.ts awaits loadDictionary() before the first render. The server and
// the tests register it up front (register-pt-PT.ts).

export const LANG_COOKIE = 'lang';
export const LANGUAGE_ENGLISH = 'en';
export const LANGUAGE_PTPT = 'pt-PT';
export type Locale = typeof LANGUAGE_ENGLISH | typeof LANGUAGE_PTPT;

const dictionaries: Partial<Record<Locale, Record<string, string>>> = {};
const patterns: Partial<Record<Locale, [match: RegExp, translation: string][]>> = {};
const dates: Partial<Record<Locale, (text: string) => string>> = {};

/**
 * `sentences` holds the text that view models build around a value ("3 months
 * behind"), keyed by the English with `%@` for a value and `%d` for one that starts with a
 * number or amount. The first match wins, so the file runs from most to least
 * literal text. `date` rewrites a finished English date and returns any other text unchanged.
 */
export function registerDictionary(
	locale: Locale,
	entries: Record<string, string>,
	sentences: Record<string, string> = {},
	date?: (text: string) => string
): void {
	dictionaries[locale] = entries;
	dates[locale] = date;
	patterns[locale] = Object.entries(sentences).map(([id, translation]) => [
		new RegExp(
			`^${id
				.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
				.replaceAll('%@', '(.+?)')
				.replaceAll('%d', '((?:[A-Z]{2,3} ?)?[^\\p{L}]*\\d.*?)')}$`,
			'u'
		),
		translation
	]);
}

/** Makes `locale` usable by translate(). English needs no dictionary. */
export async function loadDictionary(locale: Locale): Promise<void> {
	if (locale !== LANGUAGE_PTPT || dictionaries[locale]) return;
	const [entries, sentences, { portugueseDate }] = await Promise.all([
		import('./pt-PT.json'),
		import('./pt-PT-patterns.json'),
		import('./pt-PT-dates')
	]);
	registerDictionary(locale, entries.default, sentences.default, portugueseDate);
}

export function normalizeLanguage(raw: string | null | undefined): Locale | null {
	const v = raw?.trim().toLowerCase();
	if (!v) return null;
	const base = v.split(/[-_]/)[0];
	if (base === 'en') return LANGUAGE_ENGLISH;
	if (base === 'pt') return LANGUAGE_PTPT;
	return null;
}

function wantsPortuguese(header: string | null): boolean {
	if (!header) return false;
	return header
		.split(',')
		.map((part) => part.split(';')[0].trim().toLowerCase())
		.some((tag) => tag === 'pt' || tag.startsWith('pt-'));
}

export function resolveRequestLanguage(
	cookie: string | undefined,
	acceptLanguage: string | null
): Locale {
	return (
		normalizeLanguage(cookie) ??
		(wantsPortuguese(acceptLanguage) ? LANGUAGE_PTPT : LANGUAGE_ENGLISH)
	);
}

export function translate(locale: Locale, id: string): string {
	return dictionaries[locale]?.[id] || id;
}

/** A value inside a sentence: a known label or a date is translated, the rest is not. */
function translateValue(locale: Locale, value: string): string {
	return dictionaries[locale]?.[value] ?? dates[locale]?.(value) ?? value;
}

/**
 * Translate a fixed label or message that a view model produced in English.
 * Text it does not know, such as a name someone typed, comes back unchanged.
 */
export function translateLabel(locale: Locale, text: string | null | undefined): string {
	if (!text) return '';
	const known = dictionaries[locale]?.[text];
	if (known) return known;
	const date = dates[locale]?.(text) ?? text;
	if (date !== text) return date;
	for (const [match, translation] of patterns[locale] ?? []) {
		const values = match.exec(text)?.slice(1);
		if (values)
			return values.reduce(
				(s, v) => s.replace(/%[@d]/, () => translateValue(locale, v)),
				translation
			);
	}
	return text;
}

/** Format a go-i18n/iOS style template: `%@`, `%s`, `%d`, `%.2f` placeholders in order. */
export function format(template: string, ...args: TemplateArg[]): string {
	let i = 0;
	return template.replace(/%(\.\d+)?[@sdf]|%%/g, (m, prec: string | undefined) => {
		if (m === '%%') return '%';
		const v = args[i++];
		if (m.endsWith('f') && typeof v === 'number')
			return v.toFixed(prec ? Number(prec.slice(1)) : 6);
		return String(v ?? '');
	});
}

/** What a `%@`/`%s`/`%d`/`%f` placeholder can be filled with. */
export type TemplateArg = string | number | null | undefined;

export type T = (id: string, ...args: TemplateArg[]) => string;

export function translator(locale: Locale): T {
	return (id, ...args) => {
		const s = translate(locale, id);
		if (!args.length) return s;
		const date = dates[locale];
		return format(s, ...(date ? args.map((a) => (typeof a === 'string' ? date(a) : a)) : args));
	};
}
