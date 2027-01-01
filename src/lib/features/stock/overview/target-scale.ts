// Where a stock's price targets and its price of today sit on one line. Pure.

export interface ScalePoint<T> {
	target: T;
	/** Percent from the left end of the line. */
	at: number;
	/** From the price of today, as a fraction; null without a price. */
	change: number | null;
}

/**
 * The targets, lowest first, on a line from the lowest to the highest price in
 * play. A price outside the targets widens the line. `drawn` is false when
 * everything falls on one place, which says nothing.
 */
export function targetScale<T extends { price: number }>(targets: T[], price: number | null) {
	const known = targets.filter((t) => t.price > 0).sort((a, b) => a.price - b.price);
	if (known.length === 0) return null;
	const prices = [...known.map((t) => t.price), ...(price === null ? [] : [price])];
	const low = Math.min(...prices);
	const span = Math.max(...prices) - low;
	const at = (value: number) => (span > 0 ? ((value - low) / span) * 100 : 0);
	return {
		points: known.map((target): ScalePoint<T> => ({
			target,
			at: at(target.price),
			change: price === null ? null : (target.price - price) / price
		})),
		now: price === null ? null : at(price),
		drawn: span > 0
	};
}
