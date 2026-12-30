import { describe, expect, it } from 'vitest';
import {
	firstText,
	imageFileName,
	offeredKinds,
	overviewImageURL,
	parseSymbols,
	shareHref,
	stockImageURL,
	withPrivateLine,
	type ShareItem
} from './model.js';

const line = (kind: string, text: string, isPrivate = false) => ({
	kind,
	text,
	private: isPrivate
});
const held: ShareItem = {
	symbol: 'NFLX',
	name: 'Netflix',
	lines: [
		line('title', 'Netflix $NFLX'),
		line('zone', 'Cadence zone: 3x (monthly)'),
		line('price', 'Price: $64.09, 29 Dec 2026'),
		line('amount', 'Amount invested: $1,500.00', true),
		line('share', 'Portfolio share: 12.5%', true),
		line('averagePrice', 'Average price: $75.00', true),
		line('why', 'Low against its own price trend.'),
		line('footer', 'Not financial advice. norviq.org')
	]
};
const watched: ShareItem = { ...held, lines: held.lines.filter((l) => !l.private) };

describe('symbols', () => {
	it('reads the query like the backend', () => {
		expect(parseSymbols(' nflx,NVDA,,nflx, brk.b')).toEqual(['NFLX', 'NVDA', 'BRK.B']);
		expect(parseSymbols(null)).toEqual([]);
		expect(parseSymbols('a,b,c,d,e,f,g,h,i,j,k')).toHaveLength(10);
		expect(parseSymbols('A'.repeat(33))).toEqual([]);
	});

	it('builds the links', () => {
		expect(shareHref(['NFLX', 'BRK.B'])).toBe('/cadence/share?symbols=NFLX,BRK.B');
		expect(stockImageURL('A/B', 'portrait', 'pt-PT')).toBe(
			'/cadence/share/stocks/A%2FB.png?shape=portrait&lang=pt-PT'
		);
		expect(overviewImageURL(['A', 'B'], 'wide', 'en')).toBe(
			'/cadence/share/overview.png?symbols=A,B&shape=wide&lang=en'
		);
		expect(imageFileName('BRK/B')).toBe('norviq-cadence-brk-b.png');
	});
});

describe('texts', () => {
	it('starts without a private figure', () => {
		const text = firstText(held, 1, 1);
		expect(text).toBe(firstText(watched, 1, 1));
		expect(text).not.toMatch(/invested|Portfolio share|Average price/);
		expect(text.startsWith('Netflix $NFLX\n')).toBe(true);
	});

	it('numbers the posts of a thread', () => {
		expect(firstText(held, 2, 3).startsWith('2. Netflix $NFLX\n')).toBe(true);
	});

	it('adds the lines in order, whichever comes first', () => {
		let text = firstText(held, 1, 2);
		text = withPrivateLine(text, held, 'averagePrice', true);
		text = withPrivateLine(text, held, 'amount', true);
		text = withPrivateLine(text, held, 'share', true);
		expect(text.split('\n')).toEqual([
			'1. Netflix $NFLX',
			...held.lines.slice(1).map((l) => l.text)
		]);
	});

	it('keeps what the user typed', () => {
		const typed = firstText(held, 1, 1).replace('Low against its own price trend.', 'My view.');
		const on = withPrivateLine(typed, held, 'amount', true);
		expect(on).toContain('29 Dec 2026\nAmount invested: $1,500.00\nMy view.');
		expect(withPrivateLine(on, held, 'amount', false)).toBe(typed);
	});

	it('removes a figure the user has edited', () => {
		const on = withPrivateLine(firstText(held, 1, 1), held, 'amount', true);
		const edited = on.replace('$1,500.00', 'about $1.5k');
		expect(withPrivateLine(edited, held, 'amount', false)).not.toContain('1.5k');
		expect(withPrivateLine(edited, held, 'amount', true).match(/Amount invested/g)).toHaveLength(1);
	});

	it('still adds the line to a rewritten text, and nothing for a stock not held', () => {
		expect(withPrivateLine('gm', held, 'share', true)).toBe('gm\nPortfolio share: 12.5%');
		expect(withPrivateLine('gm', watched, 'share', true)).toBe('gm');
	});

	it('offers only the figures there are', () => {
		expect(offeredKinds([watched])).toEqual([]);
		expect(offeredKinds([watched, held])).toEqual(['amount', 'share', 'averagePrice']);
		const newer = { ...held, lines: [line('dividends', 'Dividends: $5', true)] };
		expect(offeredKinds([newer])).toEqual([]);
		expect(firstText(newer, 1, 1)).toBe('');
	});
});
