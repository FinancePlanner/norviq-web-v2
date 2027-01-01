import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import SimulatorResult from './SimulatorResult.svelte';

afterEach(() => cleanup());

// Every amount is a tie, which the currency format alone would round up.
const result = {
	totalCashNeeded: 1.005,
	leftoverCash: 1.025,
	currency: 'USD',
	leftoverWeightBasisPoints: 0,
	warnings: [],
	positions: [],
	diff: [],
	trades: [{ symbol: 'AAPL', side: 'buy', quantity: 1, price: 2.125, notional: 4.125 }]
};

describe('a simulation result', () => {
	it('rounds its amounts ties to even', () => {
		render(SimulatorResult, { vm: { result } } as never);
		const text = document.body.textContent ?? '';
		for (const shown of ['$1.00', '$1.02', '$2.12', '$4.12']) expect(text).toContain(shown);
		for (const up of ['$1.01', '$1.03', '$2.13', '$4.13']) expect(text).not.toContain(up);
	});
});
