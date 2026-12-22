import { describe, expect, it } from 'vitest';
import { detail, history, monthly, zone } from './fixtures.js';
import {
	cadenceCopy,
	cadencePrice,
	cadenceTabModel,
	chartGeometry,
	chartSummary,
	formatDay,
	labelledKinds,
	levelText,
	nearestLevels,
	parseDay,
	shareTitle,
	zoneKind,
	zoneStyle
} from './model.js';

const m = (tf = monthly(), isPro = false) =>
	cadenceTabModel(detail({ timeframes: { M: tf, W: { locked: true } } }), 'M', { isPro });

describe('state', () => {
	it('is not covered while the zones job has not read the symbol', () => {
		const model = cadenceTabModel(detail({ status: 'pending', timeframes: {} }), 'M');
		expect(model.state).toBe('notCovered');
		expect(model.headline).toBeNull();
	});

	it('locks a Pro timeframe for a free user, and waits for the plan for a Pro one', () => {
		expect(cadenceTabModel(detail(), 'W').state).toBe('locked');
		expect(cadenceTabModel(detail(), 'W', { isPro: true }).state).toBe('updatingPlan');
	});

	it('has no reading without a timeframe or without a row', () => {
		for (const model of [
			cadenceTabModel(detail({ timeframes: {} }), 'M'),
			m(monthly({ forming: null, confirmed: null }))
		]) {
			expect(model.state).toBe('noReading');
			expect(model.noReadingBody).toBe(cadenceCopy.noReadingBody);
			expect(model.shareable).toBe(false);
		}
	});

	it('shows an insufficient reading as the "Not enough history" badge, as iOS does', () => {
		const insufficient = zone({
			zone: 'insufficient',
			cappedZone: 'insufficient',
			percentile: null
		});
		// No historyMonths (an older server): the badge, not the floor sentence.
		const model = m(monthly({ forming: insufficient }));
		expect(model.state).toBe('ready');
		expect(model.headline?.kind).toBe('insufficient');
		expect(zoneStyle(model.headline!.kind).title).toBe('Not enough history');
		expect(model.headline?.comparison).toBe('');
		expect(model.noReadingBody).toBe('');
		// Nothing to share.
		expect(model.shareable).toBe(false);
	});

	it('shows an unknown zone as a reading, with nothing to share', () => {
		const model = m(monthly({ forming: zone({ zone: 'new_zone', cappedZone: 'new_zone' }) }));
		expect(model.state).toBe('ready');
		expect(model.headline?.kind).toBe('unknown');
		expect(model.shareable).toBe(false);
	});

	it('shares only a ready reading in a real zone', () => {
		expect(m().shareable).toBe(true);
		expect(cadenceTabModel(detail(), 'W').shareable).toBe(false);
	});

	it('reads today’s backend shape, with none of the new fields', () => {
		const model = m();
		expect(model.state).toBe('ready');
		expect(model.levels).toEqual([]);
		expect(model.headline?.shortHistory).toBe(false);
		expect(model.chartPoints).toHaveLength(121);
	});
});

describe('copy', () => {
	it('compares against the window the reading ranked', () => {
		expect(m().headline?.comparison).toBe(
			'Lower than 64% of the last 15 years against its price trend'
		);
		expect(m(monthly({ forming: zone({ percentile: 0.82 }) })).headline?.comparison).toBe(
			'Higher than 82% of the last 15 years against its price trend'
		);
		expect(
			m(monthly({ forming: zone({ percentile: 0, sampleCount: 12 }) })).headline?.comparison
		).toBe('Lowest of the last 1 year against its price trend');
		expect(m(monthly({ forming: zone({ percentile: 1 }) })).headline?.comparison).toBe(
			'Highest of the last 15 years against its price trend'
		);
		// A near-bottom rank that rounds to 100 says 99.
		expect(m(monthly({ forming: zone({ percentile: 0.001 }) })).headline?.comparison).toBe(
			'Lower than 99% of the last 15 years against its price trend'
		);
		expect(m(monthly({ forming: zone({ percentile: null }) })).headline?.comparison).toBe('');
	});

	it('explains each zone in one line that names the lens', () => {
		const kinds = ['x4', 'x3', 'x2', 'steady', 'extended', 'very_extended'];
		const lines = (basis: string) =>
			kinds.map(
				(k) =>
					m(monthly({ forming: zone({ zone: k, cappedZone: k, basis }) })).headline?.explanation
			);
		expect(lines('trend')).toEqual([
			'Very low against its own price trend',
			'Low against its own price trend',
			'A little low against its own price trend',
			'In its usual range',
			'High against its own price trend',
			'Very high against its own price trend'
		]);
		expect(lines('valuation')).toEqual([
			'Very low against its own past valuation',
			'Low against its own past valuation',
			'A little low against its own past valuation',
			'In its usual range',
			'High against its own past valuation',
			'Very high against its own past valuation'
		]);
	});

	it('leaves the explanation out when a guard moved the zone or nothing is ranked', () => {
		const line = (over: Parameters<typeof zone>[0]) =>
			m(monthly({ forming: zone(over) })).headline?.explanation;
		// Held at Steady from 4x is not "in its usual range"; the guard note says why.
		expect(line({ zone: 'x4', cappedZone: 'steady', guardReason: 'fundamentals_weakening' })).toBe(
			''
		);
		expect(line({ percentile: null })).toBe('');
		expect(line({ zone: 'insufficient', cappedZone: 'insufficient' })).toBe('');
		expect(line({ zone: 'new_zone', cappedZone: 'new_zone' })).toBe('');
	});

	it('counts weeks for the weekly timeframe', () => {
		const model = cadenceTabModel(
			detail({ timeframes: { W: monthly({ forming: zone({ sampleCount: 520 }) }) } }),
			'W'
		);
		expect(model.headline?.comparison).toBe(
			'Lower than 64% of the last 10 years against its price trend'
		);
	});

	it('never says "price trend" for a valuation reading', () => {
		const h = m(monthly({ forming: zone({ basis: 'valuation', sampleCount: 119 }) })).headline;
		expect(h?.comparison).toBe('Lower than 64% of the last 10 years on valuation');
		expect(h?.basisLine).toBe('On valuation · As of 18 Dec 2026');
	});

	it('writes the basis line', () => {
		expect(m().headline?.basisLine).toBe('Based on price trend · As of 18 Dec 2026');
	});

	it('short history names the stock’s own years and says so on the basis line', () => {
		const h = m(
			monthly({
				forming: zone({ percentile: 0.22, sampleCount: 45, shortHistory: true, historyMonths: 54 })
			})
		).headline;
		expect(h?.comparison).toBe(
			'Lower than 78% of its 4.5 years of history against its price trend'
		);
		expect(h?.basisLine).toBe('Based on price trend · As of 18 Dec 2026 · Short history');
		expect(h?.shortHistory).toBe(true);
	});

	it('under the floor says how many months there are', () => {
		const model = m(
			monthly({
				forming: zone({ zone: 'insufficient', cappedZone: 'insufficient', historyMonths: 11 }),
				confirmed: null
			})
		);
		expect(model.state).toBe('noReading');
		expect(model.headline).toBeNull();
		expect(model.noReadingBody).toBe(
			'TEST has 11 months of price history. Cadence places a stock after 24.'
		);
		expect(model.shareable).toBe(false);
	});

	it('at or over the floor an insufficient reading keeps the badge', () => {
		for (const historyMonths of [24, 120]) {
			const model = m(
				monthly({
					forming: zone({ zone: 'insufficient', cappedZone: 'insufficient', historyMonths })
				})
			);
			expect(model.state).toBe('ready');
			expect(model.headline?.kind).toBe('insufficient');
		}
	});

	it('the floor sentence needs an insufficient zone', () => {
		const model = m(monthly({ forming: zone({ historyMonths: 11 }) }));
		expect(model.state).toBe('ready');
		expect(model.headline?.kind).toBe('x2');
	});

	it('the floor sentence is monthly only; other timeframes keep the badge', () => {
		const tf = monthly({
			forming: zone({ zone: 'insufficient', cappedZone: 'insufficient', historyMonths: 11 })
		});
		const model = cadenceTabModel(detail({ timeframes: { Q: tf } }), 'Q', { isPro: true });
		expect(model.state).toBe('ready');
		expect(model.headline?.kind).toBe('insufficient');
		expect(model.noReadingBody).toBe('');
	});

	it('says what a held stock without prices is waiting for', () => {
		expect(cadenceCopy.notCoveredHeld('TEST')).toBe(
			'Cadence has no price history for TEST yet. Prices are fetched once a day, and the reading follows within 6 hours.'
		);
	});

	it('notes the last close only when the forming zone differs', () => {
		expect(m().headline?.previousNote).toBe('');
		const tf = monthly({
			confirmed: zone({ zone: 'x3', cappedZone: 'x3', periodEnd: '2026-11-30' })
		});
		expect(m(tf).headline?.previousNote).toBe('Last month closed in 3x');
	});

	it('shows the capped zone, and the guard note only where the guard held it', () => {
		const held = m(
			monthly({
				forming: zone({ zone: 'x4', cappedZone: 'steady', guardReason: 'fundamentals_weakening' })
			})
		).headline;
		expect(held?.kind).toBe('steady');
		expect(held?.isGolden).toBe(false);
		expect(held?.guardNote).toBe('Held at Steady: revenue and free cash flow are both falling.');
		expect(
			m(monthly({ forming: zone({ guardReason: 'above_bull_range' }) })).headline?.guardNote
		).toBe('');
		expect(
			m(monthly({ forming: zone({ guardChecked: false }) })).headline?.guardUncheckedNote
		).toBe("The revenue and free cash flow check couldn't run for this stock.");
	});

	it('carries no return promise and no trading-signal wording', () => {
		const all = Object.values(cadenceCopy)
			.map((v) => (typeof v === 'function' ? v('TEST', 3) : v))
			.join(' ');
		expect(all).not.toMatch(/buy zone|smart money|guarantee|profit|!/i);
		expect(cadenceCopy.disclaimer).toContain('Not financial advice');
		expect(cadenceCopy.cardFooter).toBe(
			"Cadence ranks price against the stock's own history. Not financial advice."
		);
	});
});

describe('zones, dates and prices', () => {
	it('absorbs a zone a newer server adds', () => {
		expect(zoneKind('x9')).toBe('unknown');
		expect(zoneKind(null)).toBe('unknown');
		expect(zoneStyle('very_extended').title).toBe('Very extended');
		expect(zoneStyle('x4').isGolden && zoneStyle('x3').isGolden).toBe(true);
		expect(zoneStyle('x2').isGolden).toBe(false);
	});

	it('formats a server day without a time zone', () => {
		expect(formatDay('2026-12-18')).toBe('18 Dec 2026');
		expect(formatDay('2026-01-31T00:00:00Z')).toBe('31 Jan 2026');
		expect(formatDay('soon')).toBe('');
		expect(parseDay('2026-13-01')).toBeNull();
	});

	it('prints a plain number when the currency is unknown', () => {
		expect(cadencePrice(55.1, 'USD', 'en')).toBe('$55.10');
		expect(cadencePrice(55.1, '', 'en')).toBe('55.10');
		expect(cadencePrice(1234.5, null, 'en')).toBe('1,234.50');
	});
});

describe('levels', () => {
	const levels = { x4: null, x3: 41.2, x2: 55.1, extended: 90, veryExtended: null };

	it('come from the timeframe, with x4 and very extended absent on short history', () => {
		const model = m(monthly({ priceLevels: levels }));
		expect(model.levels.map((l) => l.kind)).toEqual(['x3', 'x2', 'extended']);
		expect(model.levels.map((l) => levelText(l, cadencePrice(l.price, 'USD', 'en')))).toEqual([
			'3x below $41.20',
			'2x below $55.10',
			'Extended above $90.00'
		]);
	});

	it('on an older server, uses the valuation’s levels only for a valuation reading', () => {
		const valuation = { asOf: null, disagree: false, multiples: [], priceLevels: levels };
		// Trend leads: valuation prices would sit under "Based on price trend".
		expect(m(monthly({ valuation })).levels).toEqual([]);
		const led = m(monthly({ forming: zone({ basis: 'valuation' }), valuation }));
		expect(led.levels.map((l) => l.kind)).toEqual(['x3', 'x2', 'extended']);
	});

	it('the card keeps the three nearest the close, in ladder order', () => {
		const model = m(
			monthly({ priceLevels: { x4: 20, x3: 41.2, x2: 55.1, extended: 90, veryExtended: 140 } })
		);
		expect(nearestLevels(model.levels, 60).map((l) => l.kind)).toEqual(['x3', 'x2', 'extended']);
	});

	it('a crowded level keeps its line but loses its label', () => {
		const model = m(
			monthly({ priceLevels: { x4: 49, x3: 50, x2: 55, extended: 90, veryExtended: null } })
		);
		expect(labelledKinds(model.levels, 100)).toEqual(['x2', 'extended']);
	});
});

describe('chart', () => {
	const plot = { x: 0, y: 0, width: 600, height: 200 };

	it('needs two points', () => {
		expect(chartGeometry([], [], plot)).toBeNull();
		expect(chartGeometry(m(monthly({ history: history(0) })).chartPoints, [], plot)).toBeNull();
	});

	it('draws the line inside the plot, tints only zones that change the contribution', () => {
		const model = m(
			monthly({ priceLevels: { x4: null, x3: 30, x2: 50, extended: 80, veryExtended: null } })
		);
		const g = chartGeometry(model.chartPoints, model.levels, plot)!;
		expect(g.line).toHaveLength(121);
		for (const [x, y] of g.line) {
			expect(x).toBeGreaterThanOrEqual(0);
			expect(x).toBeLessThanOrEqual(600);
			expect(y).toBeGreaterThanOrEqual(0);
			expect(y).toBeLessThanOrEqual(200);
		}
		expect(g.bands.length).toBeGreaterThan(0);
		expect(g.bands.every((b) => b.zone !== 'steady' && b.width > 0)).toBe(true);
		expect(g.levels.map((l) => l.level.kind)).toEqual(['x3', 'x2', 'extended']);
		expect(g.xTicks.length).toBeGreaterThan(1);
		expect(g.xTicks.length).toBeLessThanOrEqual(5);
		expect(g.xTicks.at(-1)?.label).toBe('2026');
		expect(g.yTicks.length).toBeGreaterThan(1);
	});

	it('leaves out a level far from the price range', () => {
		const model = m(
			monthly({ priceLevels: { x4: 1, x3: null, x2: 50, extended: null, veryExtended: 900 } })
		);
		const g = chartGeometry(model.chartPoints, model.levels, plot)!;
		expect(g.levels.map((l) => l.level.kind)).toEqual(['x2']);
	});

	it('shows the capped zone for the current period', () => {
		const model = m(
			monthly({
				forming: zone({ zone: 'x4', cappedZone: 'steady', guardReason: 'fundamentals_weakening' }),
				history: history(24).map((p) => (p.periodEnd === '2026-12-31' ? { ...p, zone: 'x4' } : p))
			})
		);
		expect(model.chartPoints.at(-1)?.zone).toBe('steady');
	});

	it('summarises itself for a screen reader', () => {
		const model = m(
			monthly({ priceLevels: { x4: null, x3: null, x2: 55.1, extended: null, veryExtended: null } })
		);
		expect(chartSummary(model, (v) => cadencePrice(v, 'USD', 'en'))).toBe(
			'Price history since Dec 2016. Last close $60.00, in 2x. 2x below $55.10.'
		);
	});

	it('titles the share card', () => {
		expect(shareTitle(m())).toBe('TEST · Monthly · 18 Dec 2026');
	});
});
