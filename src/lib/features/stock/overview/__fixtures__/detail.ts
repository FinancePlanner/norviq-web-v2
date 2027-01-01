// Made-up view models of the stock page, for its component tests. No real figures.
import type { DetailViewModel, QuoteVM } from '../../detail.js';
import type { PriceSeries } from '../../price-series.js';

const DAY = 86_400_000;

export const TODAY = '2026-12-30';

/** Five years of weekdays, from 100 up to 290 and down to 148 in the last year. */
export function closes(from = '2021-12-30'): PriceSeries {
	const points: PriceSeries['points'] = [];
	const start = Date.parse(from);
	const end = Date.parse('2026-12-29');
	const peak = Date.parse('2026-01-02');
	for (let time = start; time <= end; time += DAY) {
		const day = new Date(time);
		if (day.getUTCDay() % 6 === 0) continue;
		const close =
			time < peak
				? 100 + (190 * (time - start)) / Math.max(DAY, peak - start)
				: 290 - (142 * (time - peak)) / (end - peak);
		points.push({ date: day.toISOString().slice(0, 10), close });
	}
	return { currency: 'USD', points };
}

const base = {
	symbol: 'ACME',
	activeTab: '',
	hasLoadError: false,
	errorMessage: '',
	portfolio: '',
	holdingUnknown: false,
	positionID: '',
	hasPosition: false,
	isPro: false,
	billingUnknown: false,
	companyName: 'Acme Corp',
	logo: '',
	symbolInitial: 'A',
	currentPrice: '$150.00',
	price: 150,
	positionValue: '—',
	positionGain: null,
	costBasis: '',
	return3M: '−12.00%',
	return3MClass: 'negative',
	return6M: '+2.00%',
	return6MClass: 'positive',
	returnYTD: '−50.00%',
	returnYTDClass: 'negative',
	return1Y: '−49.00%',
	return1YClass: 'negative',
	shares: '',
	buyPrice: '',
	boughtAt: null,
	buyDate: '',
	category: '',
	notes: '',
	hasProfile: true,
	exchange: 'Nasdaq',
	industry: 'Semiconductors',
	country: 'United States',
	ipo: 'Jan 22, 1999',
	currency: 'USD',
	estimateCurrency: 'USD',
	marketCap: '$3.36T',
	sharesOutstanding: '24B',
	website: 'https://www.acme.example/about',
	hasValuation: false,
	bearRange: '',
	baseRange: '',
	bullRange: '',
	valuationRationale: '',
	valuationTargetDate: '',
	targets: [],
	consensus: {
		hasData: false,
		error: '',
		consensus: '',
		totalRatings: 0,
		bullishPct: '',
		buckets: []
	},
	basicFinancials: { hasData: false, error: '', metrics: [], yearRange: null },
	technicals: { present: false },
	news: { hasData: false, articles: [] },
	sentiment: { hasData: false }
};

/** A stock that is not held, on the free plan. Of the other tabs only News has a model. */
export function detail(over: Partial<DetailViewModel> = {}): DetailViewModel {
	return { ...base, ...over } as unknown as DetailViewModel;
}

export const held: Partial<DetailViewModel> = {
	hasPosition: true,
	positionID: 'position-1',
	positionValue: '$3,000.00',
	positionGain: { text: '−$1,200.00 (−28.57%)', direction: 'down' },
	costBasis: '$4,200.00',
	shares: '20',
	buyPrice: '$210.00',
	boughtAt: { price: 210, currency: 'USD', date: '2025-10-20' },
	buyDate: 'Oct 20, 2025',
	category: 'Stock',
	notes: 'Bought for the long run'
};

const target = (scenario: string, price: number) => ({
	scenario,
	price,
	targetPrice: `$${price}.00`,
	targetDate: 'Jun 30, 2027'
});

export const pro: Partial<DetailViewModel> = {
	isPro: true,
	consensus: {
		hasData: true,
		error: '',
		consensus: 'Buy',
		totalRatings: 57,
		bullishPct: '84%',
		buckets: [
			{ label: 'Strong buy', count: 0 },
			{ label: 'Buy', count: 48 },
			{ label: 'Hold', count: 8 },
			{ label: 'Sell', count: 1 },
			{ label: 'Strong sell', count: 0 }
		]
	},
	targets: [target('Bear', 100), target('Base', 200), target('Bull', 300)],
	hasValuation: true,
	bearRange: '$90.00 - $110.00',
	baseRange: '$180.00 - $220.00',
	bullRange: '$280.00 - $320.00',
	valuationRationale: 'Margins hold',
	valuationTargetDate: 'Dec 31, 2027',
	basicFinancials: {
		hasData: true,
		error: '',
		metrics: [
			{ label: 'P/E ratio', value: '38.40' },
			{ label: 'Net margin', value: '52.1%' },
			{ label: 'Beta', value: '1.70' }
		],
		yearRange: { low: 140, high: 310, currency: 'USD' }
	},
	technicals: {
		present: true,
		asOf: 'Dec 29, 2026',
		trendLabel: 'Below 50 and 200-day averages',
		hasRSI: true,
		rsi: '31',
		rsiHint: 'Near oversold',
		has52Week: true,
		low52: '$141.00',
		high52: '$311.00'
	}
};

export function quote(over: Partial<QuoteVM> = {}): QuoteVM {
	return {
		symbol: 'ACME',
		hasPosition: true,
		currentPrice: '$151.00',
		price: 151,
		dayChange: { text: '−$2.58 (−1.68%)', direction: 'down' },
		positionValue: '$3,020.00',
		positionGain: { text: '−$1,180.00 (−28.10%)', direction: 'down' },
		positionToday: { text: '−$51.60', direction: 'down' },
		shares: '20',
		costBasis: '$4,200.00',
		...over
	};
}
