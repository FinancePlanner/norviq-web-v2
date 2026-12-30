import { describe, expect, it } from 'vitest';
import { holdingsComparators } from './sort.js';
import type { PositionRowVM } from './types.js';

const row = (symbol: string, hasPrice: boolean, rawGain: number, rawWeight: number) =>
	({ symbol, hasPrice, rawGain, rawWeight }) as PositionRowVM;

const rows = [row('BND', false, 0, 0), row('LOSS', true, -50, 0), row('GAIN', true, 80, 60)];
const order = (by: 'name' | 'gains' | 'weight') =>
	rows.toSorted(holdingsComparators[by]).map((r) => r.symbol);

describe('holdingsComparators', () => {
	it('puts a holding without a price last by gain, after the losses', () => {
		expect(order('gains')).toEqual(['GAIN', 'LOSS', 'BND']);
	});

	it('puts a holding without a price last by share, after one with a share of 0', () => {
		expect(order('weight')).toEqual(['GAIN', 'LOSS', 'BND']);
	});

	it('keeps it in place by name', () => {
		expect(order('name')).toEqual(['BND', 'GAIN', 'LOSS']);
	});
});
