// The live quote the header polls, shared with the position card. Pure.

import type { DetailViewModel, QuoteVM } from './detail.js';

/** The stock and the holding, as the page has them, that a quote was asked for. */
export const quoteKey = (vm: DetailViewModel): string =>
	[vm.symbol, vm.portfolio, vm.holdingUnknown, vm.positionID, vm.shares, vm.costBasis].join('|');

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
	shares: vm.shares,
	costBasis: vm.costBasis
});

/**
 * Whether the holding was changed elsewhere since the page load: the quote's value
 * is then not that of the shares and the cost on the page, which has to load again.
 * So does a page that could not tell whether the stock is held: a quote can.
 */
export const holdingChanged = (vm: DetailViewModel, quote: QuoteVM): boolean =>
	vm.holdingUnknown ||
	quote.shares !== vm.shares ||
	(vm.hasPosition && quote.costBasis !== vm.costBasis);
