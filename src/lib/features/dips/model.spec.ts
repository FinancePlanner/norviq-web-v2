import { describe, expect, it } from 'vitest';
import { translator } from '#lib/i18n/index.js';
import { percentPoints, signedPercent } from '#lib/money.js';
import { cadencePrice } from '#lib/features/stock/cadence/model.js';
import { distances, item, REFS } from './fixtures.js';
import { dipModel, dipsHref, parseRef, parseScope, trendPath } from './model.js';
import type { DipItemDTO, DipListDTO, DipRef } from './types.js';

const model = (items: DipItemDTO[], ref: DipRef = 'sma200', locale: 'en' | 'pt-PT' = 'en') => {
	const list: DipListDTO = { asOf: '2026-12-18', items };
	return dipModel(list, ref, locale, translator(locale));
};

const symbols = (rows: { symbol: string }[]) => rows.map((r) => r.symbol);

describe('dipModel', () => {
	it('shows the date of a row whose last day is not the list’s', () => {
		const m = model([item('AAA', -0.1), item('BBB', -0.05, { asOf: '2026-12-17' })]);
		expect(m.asOf).toBe('18 Dec 2026');
		expect(m.below.map((r) => r.asOf)).toEqual(['', '17 Dec 2026']);
	});

	it('does not count a distance that prints as 0.0% as below', () => {
		const m = model([item('FLAT', -0.0004), item('DOWN', -0.0006)]);
		expect(symbols(m.below)).toEqual(['DOWN']);
		expect(symbols(m.above)).toEqual(['FLAT']);
		expect(m.above[0]).toMatchObject({ distance: signedPercent(0, 'en'), below: false });
		expect(m.summary).toBe('1 of 2 is below its 200-day average');
	});

	it('lists a stock without the chosen figure apart, not as 0', () => {
		const gap = distances(-0.2);
		gap.sma200 = null;
		const items = [item('GAP', null, { distances: gap, sessions: 64 }), item('AAA', 0.1)];
		const m = model(items);
		expect(m.tooFew).toEqual([
			{
				symbol: 'GAP',
				price: cadencePrice(110, 'USD', 'en'),
				note: '64 trading days',
				href: '/portfolio/GAP'
			}
		]);
		expect([...symbols(m.below), ...symbols(m.above)]).toEqual(['AAA']);
		expect(symbols(model(items, 'sma50').below)).toEqual(['GAP']);
	});

	it('shows a status it does not know as waiting', () => {
		const m = model([
			{ symbol: 'ODD', status: 'halted', sessions: 0 } as DipItemDTO,
			item('NEXT', -0.1, { status: 'waiting' }),
			item('NOCLOSE', -0.1, { close: undefined }),
			item('HALTED', -0.1, { status: 'halted' })
		]);
		expect(m.waiting).toEqual(['HALTED', 'NEXT', 'NOCLOSE', 'ODD']);
		expect([...m.below, ...m.above, ...m.tooFew, ...m.old]).toEqual([]);
		expect(m.isEmpty).toBe(false);
	});

	it('writes a plain number when the currency is unknown', () => {
		const m = model([
			item('AAA', -0.1, { currency: undefined }),
			item('BBB', null, { currency: undefined }),
			item('CCC', null, { currency: undefined, status: 'stale' })
		]);
		expect([m.below[0].price, m.tooFew[0].price, m.old[0].price]).toEqual([
			'110.00',
			'110.00',
			'110.00'
		]);
	});

	it('sorts the deepest fall first', () => {
		const m = model([
			item('A', -0.02),
			item('B', 0.3),
			item('C', -0.2),
			item('D', 0),
			item('E', 0.1)
		]);
		expect(symbols(m.below)).toEqual(['C', 'A']);
		expect(symbols(m.above)).toEqual(['D', 'E', 'B']);
	});

	it('breaks ties by symbol', () => {
		const m = model([
			item('ZZZ', -0.1),
			item('AAA', -0.1),
			item('YYY', 0.1),
			item('BBB', 0.1),
			item('N2', null),
			item('N1', null),
			item('O2', null, { status: 'stale' }),
			item('O1', null, { status: 'stale' })
		]);
		expect(symbols(m.below)).toEqual(['AAA', 'ZZZ']);
		expect(symbols(m.above)).toEqual(['BBB', 'YYY']);
		expect(symbols(m.tooFew)).toEqual(['N1', 'N2']);
		expect(symbols(m.old)).toEqual(['O1', 'O2']);
	});

	it('words a row', () => {
		const m = model([
			item('AAPL', -0.156, { name: 'Apple Inc', cadenceZone: 'x2' }),
			item('UP', 0.078)
		]);
		expect(m.below[0]).toEqual({
			symbol: 'AAPL',
			name: 'Apple Inc',
			price: cadencePrice(110, 'USD', 'en'),
			distance: signedPercent(-0.156, 'en'),
			spoken: `${percentPoints(15.6, 'en')} below`,
			barShare: 1,
			below: true,
			trend: [113.6, 113.9, 110],
			zone: 'x2',
			asOf: '',
			href: '/portfolio/AAPL',
			newsHref: '/portfolio/AAPL/news'
		});
		expect(m.above[0]).toMatchObject({
			name: '',
			spoken: `${percentPoints(7.8, 'en')} above`,
			barShare: 0.5,
			zone: null
		});
	});

	const [ten, four] = [percentPoints(10, 'en'), percentPoints(4, 'en')];
	const [dez, quatro] = [percentPoints(10, 'pt-PT'), percentPoints(4, 'pt-PT')];

	it.each([
		['sma200', 'en', [`${ten} below`, 'level', `${four} above`]],
		['high52w', 'en', [`${ten} below`, 'level', `${four} above`]],
		['m1', 'en', [`down ${ten}`, 'unchanged', `up ${four}`]],
		['sma200', 'pt-PT', [`${dez} abaixo`, 'ao mesmo nível', `${quatro} acima`]],
		['m1', 'pt-PT', [`desceu ${dez}`, 'inalterado', `subiu ${quatro}`]]
	] as const)('says the distance for %s in %s', (ref, locale, spoken) => {
		const m = model([item('A', -0.1), item('B', 0.0004), item('C', 0.04)], ref, locale);
		expect([...m.below, ...m.above].map((r) => r.spoken)).toEqual(spoken);
	});

	it.each([-0.00049, -0.0004, -0.0000001, -0])('prints %s as zero, with no sign', (distance) => {
		const [row] = model([item('A', distance)], 'm1').above;
		expect(row.distance).toBe('0.0%');
		expect(row.spoken).toBe('unchanged');
	});

	it('has no date when the server sends none', () => {
		const list: DipListDTO = {
			asOf: null,
			items: [item('A', null, { status: 'waiting', asOf: undefined })]
		};
		const m = dipModel(list, 'sma200', 'en', translator('en'));
		expect(m).toMatchObject({ asOf: null, summary: '', waiting: ['A'] });
	});

	it('gives no zone for one it does not know', () => {
		const m = model([item('A', -0.1, { cadenceZone: 'sideways' })]);
		expect(m.below[0].zone).toBeNull();
	});

	it('draws no bar when every distance is zero', () => {
		expect(model([item('A', 0)]).above[0].barShare).toBe(0);
	});

	it('never ranks an old price, even with a figure', () => {
		const m = model([
			item('SHEL', -0.3, { status: 'stale' }),
			item('BP', 0.2, { status: 'stale' }),
			item('AAA', -0.1)
		]);
		expect(symbols(m.old)).toEqual(['BP', 'SHEL']);
		expect(symbols(m.below)).toEqual(['AAA']);
		expect(m.above).toEqual([]);
		expect(m.summary).toBe('1 of 1 is below its 200-day average');
	});

	it('counts none when every ranked stock is at or above', () => {
		const m = model([item('A', 0), item('B', 0.1), item('C', 0.2)]);
		expect(m.summary).toBe('0 of 3 are below their 200-day average');
		expect(m.below).toEqual([]);
		expect(symbols(m.above)).toEqual(['A', 'B', 'C']);
	});

	it('lists an old price apart with its date', () => {
		const m = model([
			item('SHEL', null, { status: 'stale', asOf: '2026-12-09', trend: [], currency: 'USD' })
		]);
		expect(m.old).toEqual([
			{
				symbol: 'SHEL',
				price: cadencePrice(110, 'USD', 'en'),
				note: '9 Dec 2026',
				href: '/portfolio/SHEL'
			}
		]);
		expect(m.summary).toBe('');
	});

	it('uses change titles for m1', () => {
		const m = model([item('A', -0.1), item('B', 0.1)], 'm1');
		expect([m.belowTitle, m.aboveTitle]).toEqual(['Fell', 'Unchanged or up']);
		expect(m.summary).toBe('1 of 2 fell over 1 month');
		const level = model([item('A', -0.1)], 'high52w');
		expect([level.belowTitle, level.aboveTitle]).toEqual(['Below', 'At or above']);
		expect(level.summary).toBe('1 of 1 is below its 52-week high');
	});

	it('is empty only for an answer without stocks', () => {
		const m = dipModel({ asOf: null, items: [] }, 'sma200', 'en', translator('en'));
		expect(m).toMatchObject({ isEmpty: true, asOf: null, summary: '' });
	});

	it('writes the summary and the rest in pt-PT', () => {
		const items = [
			item('A', -0.1),
			item('B', 0.1, { asOf: '2026-12-17' }),
			item('C', null, { sessions: 64 })
		];
		const m = model(items, 'sma200', 'pt-PT');
		expect(m.summary).toBe('1 de 2 está abaixo da média de 200 dias');
		expect([m.belowTitle, m.aboveTitle]).toEqual(['Abaixo', 'Ao nível ou acima']);
		expect(m.asOf).toBe('18 dez 2026');
		expect(m.above[0].asOf).toBe('17 dez 2026');
		expect(m.tooFew[0].note).toBe('64 dias de negociação');
		const change = model(items, 'm1', 'pt-PT');
		expect([change.belowTitle, change.aboveTitle]).toEqual([
			'Desceram',
			'Sem alteração ou a subir'
		]);
	});

	it.each([
		[
			'sma200',
			'1 of 3 is below its 200-day average',
			'2 of 3 are below their 200-day average',
			'1 de 3 está abaixo da média de 200 dias',
			'2 de 3 estão abaixo da média de 200 dias'
		],
		[
			'sma100',
			'1 of 3 is below its 100-day average',
			'2 of 3 are below their 100-day average',
			'1 de 3 está abaixo da média de 100 dias',
			'2 de 3 estão abaixo da média de 100 dias'
		],
		[
			'sma50',
			'1 of 3 is below its 50-day average',
			'2 of 3 are below their 50-day average',
			'1 de 3 está abaixo da média de 50 dias',
			'2 de 3 estão abaixo da média de 50 dias'
		],
		[
			'sma10',
			'1 of 3 is below its 10-day average',
			'2 of 3 are below their 10-day average',
			'1 de 3 está abaixo da média de 10 dias',
			'2 de 3 estão abaixo da média de 10 dias'
		],
		[
			'high52w',
			'1 of 3 is below its 52-week high',
			'2 of 3 are below their 52-week high',
			'1 de 3 está abaixo do máximo de 52 semanas',
			'2 de 3 estão abaixo do máximo de 52 semanas'
		],
		[
			'd1',
			'1 of 3 fell over 1 day',
			'2 of 3 fell over 1 day',
			'1 de 3 desceu em 1 dia',
			'2 de 3 desceram em 1 dia'
		],
		[
			'w1',
			'1 of 3 fell over 1 week',
			'2 of 3 fell over 1 week',
			'1 de 3 desceu em 1 semana',
			'2 de 3 desceram em 1 semana'
		],
		[
			'm1',
			'1 of 3 fell over 1 month',
			'2 of 3 fell over 1 month',
			'1 de 3 desceu em 1 mês',
			'2 de 3 desceram em 1 mês'
		],
		[
			'm3',
			'1 of 3 fell over 3 months',
			'2 of 3 fell over 3 months',
			'1 de 3 desceu em 3 meses',
			'2 de 3 desceram em 3 meses'
		],
		[
			'm6',
			'1 of 3 fell over 6 months',
			'2 of 3 fell over 6 months',
			'1 de 3 desceu em 6 meses',
			'2 de 3 desceram em 6 meses'
		],
		[
			'y1',
			'1 of 3 fell over 1 year',
			'2 of 3 fell over 1 year',
			'1 de 3 desceu em 1 ano',
			'2 de 3 desceram em 1 ano'
		]
	] as const)('words the count for %s', (ref, one, two, um, dois) => {
		const of3 = (second: number, locale: 'en' | 'pt-PT') =>
			model([item('A', -0.1), item('B', second), item('C', 0.1)], ref, locale).summary;
		expect([of3(0.1, 'en'), of3(-0.1, 'en')]).toEqual([one, two]);
		expect([of3(0.1, 'pt-PT'), of3(-0.1, 'pt-PT')]).toEqual([um, dois]);
	});

	it('counts one trading day in the singular', () => {
		const items = [item('A', null, { sessions: 1 })];
		expect(model(items).tooFew[0].note).toBe('1 trading day');
		expect(model(items, 'sma200', 'pt-PT').tooFew[0].note).toBe('1 dia de negociação');
	});

	it('lets the printed figure decide what is below', () => {
		const m = model([item('HALF', -0.0005), item('LESS', -0.0004)]);
		expect(m.below.map((r) => [r.symbol, r.distance])).toEqual([
			['HALF', signedPercent(-0.001, 'en')]
		]);
		expect(m.above.map((r) => [r.symbol, r.distance])).toEqual([['LESS', '0.0%']]);
	});

	it('links a symbol with a slash or dot safely', () => {
		const m = model([item('BRK.B', -0.2), item('A/B', -0.1)]);
		expect(m.below.map((r) => [r.href, r.newsHref])).toEqual([
			['/portfolio/BRK.B', '/portfolio/BRK.B/news'],
			['/portfolio/A%2FB', '/portfolio/A%2FB/news']
		]);
	});
});

describe('parseScope', () => {
	it('reads the watchlist, and holdings for anything else', () => {
		expect(parseScope('watchlist')).toBe('watchlist');
		expect(parseScope('all')).toBe('holdings');
		expect(parseScope(null)).toBe('holdings');
	});
});

describe('parseRef', () => {
	it.each(REFS)('keeps %s', (ref) => {
		expect(parseRef(ref)).toBe(ref);
	});

	it.each([null, undefined, '', 'SMA50', 'sma20', 'constructor'])(
		'parseRef falls back to sma200 for %s',
		(raw) => {
			expect(parseRef(raw)).toBe('sma200');
		}
	);
});

describe('the column over the figures', () => {
	const title = (ref: DipRef, locale: 'en' | 'pt-PT' = 'en') =>
		model([item('AAA', -0.1)], ref, locale).distanceTitle;

	it.each(['sma200', 'sma100', 'sma50', 'sma10', 'high52w'] as const)('%s is a distance', (ref) => {
		expect(title(ref)).toBe('Distance');
		expect(title(ref, 'pt-PT')).toBe('Distância');
	});

	it.each(['d1', 'w1', 'm1', 'm3', 'm6', 'y1'] as const)('%s is a change', (ref) => {
		expect(title(ref)).toBe('Change');
		expect(title(ref, 'pt-PT')).toBe('Variação');
	});
});

describe('trendPath', () => {
	it('spans the box, the highest close at the top', () => {
		expect(trendPath([10, 30, 20], 100, 40)).toBe('M0.0 40.0L50.0 0.0L100.0 20.0');
	});

	it('draws a flat series as a line', () => {
		expect(trendPath([5, 5, 5], 100, 40)).toBe('M0.0 20.0L50.0 20.0L100.0 20.0');
	});

	it('draws nothing under two values', () => {
		expect(trendPath([], 100, 40)).toBe('');
		expect(trendPath([5], 100, 40)).toBe('');
	});
});

describe('dipsHref', () => {
	it('names the list and the comparison', () => {
		expect(dipsHref('watchlist', 'high52w')).toBe('/dip-finder?scope=watchlist&ref=high52w');
	});
});
