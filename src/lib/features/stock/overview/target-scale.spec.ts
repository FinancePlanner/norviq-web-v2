import { describe, expect, it } from 'vitest';
import { targetScale } from './target-scale.js';

const targets = [
	{ scenario: 'Bull', price: 300 },
	{ scenario: 'Bear', price: 100 },
	{ scenario: 'Base', price: 200 }
];

describe('targetScale', () => {
	it('puts every price where its size says', () => {
		const scale = targetScale(targets, 150)!;
		expect(scale.points.map((p) => [p.target.scenario, p.at])).toEqual([
			['Bear', 0],
			['Base', 50],
			['Bull', 100]
		]);
		expect(scale.now).toBe(25);
	});

	it('widens for a price outside the targets instead of moving it', () => {
		const scale = targetScale(targets, 500)!;
		expect(scale.now).toBe(100);
		expect(scale.points.map((p) => p.at)).toEqual([0, 25, 50]);
		expect(targetScale(targets, 50)).toMatchObject({ now: 0 });
	});

	it('measures each target from the price of today', () => {
		const from = (price: number | null) => targetScale(targets, price)!.points.map((p) => p.change);
		expect(from(200)).toEqual([-0.5, 0, 0.5]);
		expect(from(null)).toEqual([null, null, null]);
	});

	it('marks no price it does not know, and draws no scale for one place', () => {
		expect(targetScale(targets, null)!.now).toBeNull();
		expect(targetScale([], 150)).toBeNull();
		expect(targetScale([{ scenario: 'Base', price: 0 }], 150)).toBeNull();
		expect(targetScale(targets.slice(0, 1), null)).toMatchObject({ now: null, drawn: false });
		expect(targetScale(targets.slice(0, 1), 300)).toMatchObject({ drawn: false });
		expect(targetScale(targets.slice(0, 1), 150)).toMatchObject({ now: 0, drawn: true });
	});
});
