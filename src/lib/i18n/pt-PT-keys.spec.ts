import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { translateLabel, translator } from './index';
import catalogue from './pt-PT.json';
import sentences from './pt-PT-patterns.json';

const entries: Record<string, string> = catalogue;
const PLACEHOLDER = /%(\.\d+)?[@sdf]/g;
const ID = /\btr?\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;

/** Every id the app passes to t() (or `tr`, its alias) as a literal, with one file that uses it. */
function usedIDs(): Map<string, string> {
	const used = new Map<string, string>();
	for (const name of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
		if (!/\.(svelte|ts)$/.test(name) || /\.spec\.ts$|\.d\.ts$/.test(name)) continue;
		const file = join('src', name);
		// Skips the generated API schema.
		if (statSync(file).size > 400_000) continue;
		for (const [, single, double] of readFileSync(file, 'utf8').matchAll(ID))
			used.set((single ?? double).replace(/\\(.)/g, '$1'), file);
	}
	return used;
}

describe('pt-PT catalogue', () => {
	it('translates every string the app passes to t()', () => {
		const used = usedIDs();
		expect(used.size).toBeGreaterThan(2000);
		expect([...used].filter(([id]) => !entries[id])).toEqual([]);
	});

	it('has each string once', () => {
		// A second entry of the same name silently wins when the file is read.
		const names = readFileSync('src/lib/i18n/pt-PT.json', 'utf8').match(/^\t"(?:[^"\\]|\\.)*":/gm)!;
		expect(names.length).toBeGreaterThan(5000);
		expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
	});

	// Dotted ids and positional placeholders come from the iOS catalogue.
	it('keeps the placeholders of every sentence', () => {
		const count = (s: string) => (s.match(PLACEHOLDER) ?? []).length;
		const wrong = Object.entries({ ...entries, ...sentences }).filter(
			([id, text]) =>
				!/%\d\$|^[a-z.]+$/.test(id) && !/%\d\$/.test(text) && count(id) !== count(text)
		);
		expect(wrong).toEqual([]);
	});
});

describe('translateLabel', () => {
	it.each([
		['3 price alerts', '3 alertas (price)'],
		['+5 vs yesterday', '+5 face a ontem'],
		['On track', 'No bom caminho'],
		['3 posts', '3 publicações'],
		['1 of 5 free requests left this month', 'Restam 1 de 5 pedidos gratuitos este mês'],
		['12 of 40 positions (30%)', '12 de 40 posições (30%)'],
		[
			'Price data for BTC isn’t available right now',
			'Os dados de preço de BTC não estão disponíveis de momento'
		]
	])('translates %s', (text, expected) => {
		expect(translateLabel('pt-PT', text)).toBe(expected);
	});

	it.each([
		['December 2026', 'dezembro de 2026'],
		['Dec 2026', 'dez 2026'],
		['Dec 21', '21 dez'],
		['Dec 21, 2026', '21 dez 2026'],
		['21 Dec 2026', '21 dez 2026'],
		['Monday, December 21', 'segunda-feira, 21 de dezembro'],
		['Dec 21, 14:05 UTC', '21 dez, 14:05 UTC'],
		['Dec 21 – 27, 2026', '21 – 27 dez 2026']
	])('writes the date %s in Portuguese', (text, expected) => {
		expect(translateLabel('pt-PT', text)).toBe(expected);
		expect(translateLabel('en', text)).toBe(text);
	});

	it('writes a date inside a sentence in Portuguese', () => {
		expect(translator('pt-PT')('Nothing logged in %@', 'December 2026')).toContain(
			'dezembro de 2026'
		);
		expect(translateLabel('pt-PT', 'May')).toBe('May');
		expect(translateLabel('pt-PT', 'March with Ana')).toBe('March with Ana');
	});

	it('leaves English readers and unknown text alone', () => {
		expect(translateLabel('en', '3 posts')).toBe('3 posts');
		expect(translateLabel('pt-PT', 'Dinner with Ana')).toBe('Dinner with Ana');
		expect(translateLabel('pt-PT', 'Coffee from Lisbon')).toBe('Coffee from Lisbon');
		expect(translateLabel('pt-PT', undefined)).toBe('');
	});
});
