// The live quote the header polls, shared with the position card. Pure.

import type { DetailViewModel, QuoteVM } from './detail.js';

/**
 * What a quote was worked out for. A changed holding is another key, so its value
 * is never the new share count beside the old total.
 */
export const quoteKey = (vm: DetailViewModel): string =>
	[vm.symbol, vm.positionID, vm.shares, vm.costBasis].join('|');

/** The page load's figures as a quote. It has no day change to give. */
export const firstQuote = (vm: DetailViewModel): QuoteVM => ({
	symbol: vm.symbol,
	hasPosition: vm.hasPosition,
	currentPrice: vm.currentPrice,
	price: vm.price,
	dayChange: null,
	positionValue: vm.positionValue,
	positionGain: vm.positionGain,
	positionToday: null,
	costBasis: vm.costBasis
});
