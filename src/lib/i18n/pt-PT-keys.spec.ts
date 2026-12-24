import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { translateLabel } from './index';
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
		['3 months behind', '3 meses de atraso'],
		['12 of 40 positions (30%)', '12 de 40 posições (30%)'],
		[
			'Price data for BTC isn’t available right now',
			'Os dados de preço de BTC não estão disponíveis de momento'
		]
	])('translates %s', (text, expected) => {
		expect(translateLabel('pt-PT', text)).toBe(expected);
	});

	it('leaves English readers and unknown text alone', () => {
		expect(translateLabel('en', '3 months behind')).toBe('3 months behind');
		expect(translateLabel('pt-PT', 'Dinner with Ana')).toBe('Dinner with Ana');
		expect(translateLabel('pt-PT', 'Coffee from Lisbon')).toBe('Coffee from Lisbon');
		expect(translateLabel('pt-PT', undefined)).toBe('');
	});
});
