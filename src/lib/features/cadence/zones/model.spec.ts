import { describe, expect, it } from 'vitest';
import { zone } from '#lib/features/stock/cadence/fixtures.js';
import type { CadenceListItemDTO } from '#lib/features/stock/cadence/types.js';
import { cadenceZonesModel, parseScope } from './model.js';

const item = (over: Partial<CadenceListItemDTO> = {}): CadenceListItemDTO => ({
	symbol: 'AAA',
	status: 'ready',
	confirmed: null,
	forming: zone(),
	...over
});

describe('cadenceZonesModel', () => {
	it('groups by the capped zone, deepest first, symbols sorted', () => {
		const m = cadenceZonesModel([
			item({ symbol: 'ZZZ', forming: zone({ cappedZone: 'steady' }) }),
			item({ symbol: 'BBB', forming: zone({ zone: 'x4', cappedZone: 'x2' }) }),
			item({ symbol: 'AAA', forming: zone({ cappedZone: 'x2' }) }),
			item({ symbol: 'CCC', forming: zone({ cappedZone: 'x4' }) })
		]);
		expect(m.sections.map((s) => [s.kind, s.rows.map((r) => r.symbol)])).toEqual([
			['x4', ['CCC']],
			['x2', ['AAA', 'BBB']],
			['steady', ['ZZZ']]
		]);
	});

	it('marks 4x and 3x sections golden', () => {
		const m = cadenceZonesModel([
			item({ symbol: 'A', forming: zone({ cappedZone: 'x4' }) }),
			item({ symbol: 'B', forming: zone({ cappedZone: 'x3' }) }),
			item({ symbol: 'C', forming: zone({ cappedZone: 'x2' }) })
		]);
		expect(m.sections.map((s) => [s.kind, s.isGolden])).toEqual([
			['x4', true],
			['x3', true],
			['x2', false]
		]);
	});

	it('reads the forming reading first, the confirmed one when nothing is forming', () => {
		const m = cadenceZonesModel([
			item({ symbol: 'A', forming: null, confirmed: zone({ cappedZone: 'extended', close: 12.5 }) })
		]);
		expect(m.sections[0].kind).toBe('extended');
		expect(m.sections[0].rows[0].close).toBe(12.5);
	});

	it('puts an unknown zone from a newer server with Not enough history', () => {
		const m = cadenceZonesModel([
			item({ symbol: 'A', forming: zone({ cappedZone: 'sideways' }) }),
			item({ symbol: 'B', forming: zone({ cappedZone: 'insufficient' }) })
		]);
		expect(m.sections.map((s) => [s.kind, s.title, s.rows.map((r) => r.symbol)])).toEqual([
			['insufficient', 'Not enough history', ['A', 'B']]
		]);
	});

	it('lists pending symbols and symbols without a reading apart', () => {
		const m = cadenceZonesModel([
			item({ symbol: 'P', status: 'pending', forming: null }),
			item({ symbol: 'N', forming: null, confirmed: null }),
			item({ symbol: 'R' })
		]);
		expect(m.pending).toEqual(['N', 'P']);
		expect(m.sections.flatMap((s) => s.rows.map((r) => r.symbol))).toEqual(['R']);
		expect(m.isEmpty).toBe(false);
	});

	it('notes last month only when it closed in another zone', () => {
		const m = cadenceZonesModel([
			item({
				symbol: 'A',
				forming: zone({ cappedZone: 'x3' }),
				confirmed: zone({ cappedZone: 'x2' })
			}),
			item({
				symbol: 'B',
				forming: zone({ cappedZone: 'x2' }),
				confirmed: zone({ cappedZone: 'x2' })
			})
		]);
		const rows = m.sections.flatMap((s) => s.rows);
		expect(rows.find((r) => r.symbol === 'A')?.note).toBe('Last month closed in 2x');
		expect(rows.find((r) => r.symbol === 'B')?.note).toBe('');
	});

	it('names the lens of each reading', () => {
		const m = cadenceZonesModel([
			item({ symbol: 'V', forming: zone({ basis: 'valuation' }) }),
			item({ symbol: 'T', forming: zone({ basis: 'trend' }) })
		]);
		const rows = m.sections[0].rows;
		expect(rows.map((r) => [r.symbol, r.basisLabel])).toEqual([
			['T', 'Based on price trend'],
			['V', 'On valuation']
		]);
	});

	it('links each row to the stock page Cadence tab', () => {
		const m = cadenceZonesModel([item({ symbol: 'BRK.B' })]);
		expect(m.sections[0].rows[0].href).toBe('/portfolio/BRK.B/cadence');
	});

	it('is empty for no symbols', () => {
		expect(cadenceZonesModel([]).isEmpty).toBe(true);
	});
});

describe('parseScope', () => {
	it.each([
		['watchlist', 'watchlist'],
		['holdings', 'holdings'],
		[null, 'holdings'],
		['WATCHLIST', 'holdings'],
		['all', 'holdings']
	])('%s reads as %s', (raw, want) => {
		expect(parseScope(raw)).toBe(want);
	});
});
