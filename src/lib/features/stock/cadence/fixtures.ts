// Test fixtures for the Cadence model, the share card and its route. The
// symbol is a placeholder and the prices are arbitrary test values, never
// shown in the product.

import type {
	CadenceHistoryPointDTO,
	CadenceStockDetailDTO,
	CadenceTimeframeDTO,
	CadenceZoneDTO
} from './types.js';

export function zone(over: Partial<CadenceZoneDTO> = {}): CadenceZoneDTO {
	return {
		zone: 'x2',
		cappedZone: 'x2',
		multiplier: 2,
		guardReason: null,
		guardChecked: true,
		periodEnd: '2026-12-31',
		asOf: '2026-12-18',
		close: 60,
		trend: 72,
		distance: -0.16,
		percentile: 0.36,
		sampleCount: 179,
		touchZone: null,
		ruleVersion: 2,
		basis: 'trend',
		trendZone: 'x2',
		trendPercentile: 0.36,
		valuationZone: null,
		valuationPercentile: null,
		...over
	};
}

/** `count` month-ends ending 2026-11-30, then the forming December point. */
export function history(count: number): CadenceHistoryPointDTO[] {
	const zones = ['steady', 'x2', 'x3', 'steady', 'extended', 'very_extended', 'x4'];
	const out: CadenceHistoryPointDTO[] = [];
	for (let i = count - 1; i >= 0; i--) {
		// Month-end, counted back from November 2026.
		const index = 2026 * 12 + 10 - i;
		const year = Math.floor(index / 12);
		const month = (index % 12) + 1;
		const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
		const n = count - 1 - i;
		out.push({
			periodEnd: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
			close: 40 + 25 * Math.sin(n / 9) + n * 0.2,
			trend: null,
			zone: zones[Math.floor(n / 8) % zones.length],
			touchZone: null,
			basis: 'trend'
		});
	}
	out.push({
		periodEnd: '2026-12-31',
		close: 60,
		trend: null,
		zone: 'x2',
		touchZone: null,
		basis: 'trend'
	});
	return out;
}

export function monthly(over: Partial<CadenceTimeframeDTO> = {}): CadenceTimeframeDTO {
	return {
		locked: false,
		confirmed: zone({ periodEnd: '2026-11-30', asOf: '2026-11-30' }),
		forming: zone(),
		history: history(120),
		valuation: null,
		...over
	};
}

/** A detail exactly as today's backend sends it: none of the new fields. */
export function detail(over: Partial<CadenceStockDetailDTO> = {}): CadenceStockDetailDTO {
	return {
		symbol: 'TEST',
		status: 'ready',
		timeframes: {
			M: monthly(),
			W: { locked: true },
			Q: { locked: true },
			Y: { locked: true }
		},
		rules: { version: 2 },
		...over
	};
}
