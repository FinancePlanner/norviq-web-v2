// Made-up `/v1/dips` items for the specs.

import type { DipItemDTO, DipRef } from './types.js';

export const REFS: DipRef[] = [
	'sma200',
	'sma100',
	'sma50',
	'sma10',
	'high52w',
	'd1',
	'w1',
	'm1',
	'm3',
	'm6',
	'y1'
];

/** The same distance for every comparison. */
export const distances = (value: number | null): DipItemDTO['distances'] =>
	Object.fromEntries(REFS.map((ref) => [ref, value]));

export const item = (
	symbol: string,
	distance: number | null,
	over: Partial<DipItemDTO> = {}
): DipItemDTO => ({
	symbol,
	status: 'ready',
	asOf: '2026-12-18',
	close: 110,
	currency: 'USD',
	sessions: 260,
	distances: distances(distance),
	trend: [113.6, 113.9, 110],
	...over
});
