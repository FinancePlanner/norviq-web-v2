// handlers.AppHandler.StockDetail for both v2 routes ([symbol] and
// [symbol]/[tab]), including the chi route-level feature gates.

import { error, type RequestEvent } from '@sveltejs/kit';
import { Feature } from '#lib/billing.js';
import { isValidStockTab } from '#lib/nav.js';
import { allowedSymbol } from '#lib/publicsymbols.js';
import { config, publicPagesEnabled } from '#lib/server/env.js';
import { refuseWithoutFeature } from '#lib/server/guards.js';
import {
	loadForecast,
	loadPriceSeries,
	loadSentiment,
	loadStockDetailViewModel
} from './detail.server.js';
import { labelTitle } from './format.js';

// server.go: r.With(require…).Get("/portfolio/{symbol}/<tab>", StockDetail).
// chi matched these literally (case-sensitive); anything else fell through to
// /portfolio/{symbol}/{tab} with no route gate.
const routeGates = new Map<string, [feature: string, name: string]>(
	Object.entries({
		financials: [Feature.MarketFundamentals, 'Stock fundamentals'],
		valuation: [Feature.MarketFundamentals, 'Stock fundamentals'],
		ownership: [Feature.MarketFundamentals, 'Stock fundamentals'],
		compare: [Feature.PeerComparison, 'Peer comparison'],
		earnings: [Feature.EarningsText, 'Earnings']
	})
);

/** normalizeStockDetailTab */
function normalizeTab(tab: string): string {
	const t = tab.trim().toLowerCase();
	return t === 'overview' ? '' : t;
}

/** The address of the stock's public page; '' for a stock that has none. */
function publicPageURL(symbol: string): string {
	const cfg = config();
	return publicPagesEnabled(cfg) && allowedSymbol(symbol) ? `${cfg.publicBaseURL}/s/${symbol}` : '';
}

export async function loadStockPage(
	event: RequestEvent,
	rawTab: string,
	{ isPro, billingUnknown }: { isPro: boolean; billingUnknown: boolean }
) {
	const gate = routeGates.get(rawTab);
	if (gate) await refuseWithoutFeature(event, ...gate);

	const symbol = (event.params.symbol ?? '').trim().toUpperCase();
	const tab = normalizeTab(rawTab);
	if (!isValidStockTab(tab)) error(404, 'Not Found');

	const q = event.url.searchParams;
	// Started first and streamed: the page does not wait for the chart. Nothing
	// here may read `range`, or every click on one would load the page again.
	const series = tab === '' ? loadPriceSeries(event, symbol) : null;
	const loading = loadStockDetailViewModel(
		event,
		symbol,
		q.get('portfolio'),
		tab,
		q.get('peer') ?? '',
		q.get('filing') ?? '',
		isPro,
		billingUnknown
	);
	// The slow parts of two tabs, streamed as well. A free account does not ask.
	const open = isPro || billingUnknown;
	const forecast =
		open && tab === 'valuation'
			? loadForecast(
					event,
					symbol,
					loading.then((loaded) => loaded.currency)
				)
			: null;
	const sentiment = open && tab === 'news' ? loadSentiment(event, symbol) : null;
	const vm = await loading;
	vm.isPro = isPro;
	return {
		vm,
		series,
		forecast,
		sentiment,
		/** The day the chart's ranges count back from: the server's, in UTC. */
		today: new Date().toISOString().slice(0, 10),
		shareURL: publicPageURL(symbol),
		isPro,
		title: vm.symbol + ' - ' + (tab !== '' ? labelTitle(tab) : 'Overview') + ' - Norviq'
	};
}
