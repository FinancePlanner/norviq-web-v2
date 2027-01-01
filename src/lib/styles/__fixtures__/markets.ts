// Made-up page data for the rhythm checks of the markets, economy, crypto,
// report and research pages.

const line = { labels: ['2026-11-01', '2026-12-01'], values: [17000, 18045.69] };

export const reports = {
	currency: 'USD',
	spendCurrency: 'USD',
	tab: '',
	activePath: '/reports',
	isPro: true,
	reportsAvailable: true,
	hasLoadError: false,
	errorMessage: '',
	netWorth: {
		available: true,
		totalValue: '$18,045.69',
		changeLabel: '−4.2% 1 month',
		changePositive: false,
		asOfCaption: 'Prices as of 31 Dec 2026',
		chartSummary: null,
		chart: line
	},
	quickStats: { available: false, error: 'Quick stats unavailable.', stats: [] },
	insights: {
		available: true,
		financialHealth: {
			scoreText: '40',
			summaryText: 'Needs attention',
			tone: 'warning',
			ringPercent: 40,
			unavailable: false
		},
		insightCards: [
			{
				title: 'Savings rate',
				value: '100%',
				detail: 'Planned vs actual',
				iconKind: 'trending',
				tone: 'success'
			},
			{
				title: 'Cash buffer',
				value: '$12.50',
				detail: 'Liquid reserve',
				iconKind: 'cash',
				tone: 'blue'
			}
		]
	},
	performance: {
		available: true,
		error: '',
		changeLabel: '−4.2% 1 month',
		changePositive: false,
		asOfCaption: null,
		chartSummary: null,
		chart: line
	},
	allocation: {
		available: true,
		chart: null,
		rows: [
			{
				label: 'Information Technology',
				value: '$12,345.60',
				percent: '68.4%',
				overweight: '',
				color: '#888'
			}
		]
	},
	spending: {
		available: true,
		latestMonth: '$1,234.50',
		changeLabel: '',
		changePositive: true,
		chart: line
	},
	budgetTracking: { available: false, rows: [] },
	savingsRate: {
		available: true,
		latestRate: '34.0%',
		changeLabel: '',
		changePositive: true,
		chart: line
	},
	householdSplit: {
		available: false,
		hasPartner: false,
		myActual: '',
		partnerActual: '',
		myPlanned: '',
		partnerPlanned: '',
		mySharePct: 0
	},
	cashFlow: {
		available: true,
		latestNet: '$920.00',
		latestIncome: '$4,000.00',
		latestExpenses: '$3,080.00',
		changeLabel: '',
		changePositive: true,
		chart: line
	}
};

const template = {
	id: 't1',
	input: {
		name: 'Quarterly portfolio review',
		description: 'Holdings, allocation and performance for the quarter.',
		theme: 'midnight',
		pageSettings: { size: 'a4', orientation: 'portrait' },
		blocks: [{}, {}]
	},
	revision: 3
};

export const advanced = {
	templates: [template],
	schedules: [
		{
			id: 's1',
			input: {
				name: 'Monthly review',
				recurrence: { frequency: 'monthly' },
				outputFormats: ['pdf']
			},
			nextRunAt: '2027-02-01T08:00:00Z',
			pausedReason: ''
		}
	],
	runs: [
		{
			id: 'r1',
			status: 'completed',
			createdAt: '2026-12-31T23:30:00Z',
			failureReason: '',
			artifacts: [
				{ id: 'a1', format: 'pdf' },
				{ id: 'a2', format: 'xlsx' }
			]
		}
	],
	portfolios: [{ id: 'p1', name: 'Main Portfolio', mode: 'actual' }],
	notice: 'Template saved.',
	error: '',
	isPro: true
};

export const research = {
	filterSymbol: 'AAPL',
	savedMemos: [
		{
			id: 'm1',
			symbol: 'AAPL',
			createdAt: '4 Mar 2026',
			title: 'Services carry the margin',
			verdict: 'Hold while services grow faster than devices.'
		},
		{
			id: 'm2',
			symbol: 'MSFT',
			createdAt: '5 Mar 2026',
			title: 'Cloud growth',
			verdict: 'Watch the capital spending.'
		}
	],
	notes: [
		{
			id: 'n1',
			symbol: 'GRAB',
			title: 'Deliveries turn a profit',
			thesis: 'Scale in Southeast Asia lowers the cost of each order.',
			risks: 'Competition.',
			catalyst: 'Next results.'
		},
		{ id: 'n2', symbol: 'NVDA', title: 'Supply', thesis: 'Demand stays ahead of supply.' }
	]
};

export const memo = {
	id: 'm1',
	symbol: 'AAPL',
	title: 'Services carry the margin',
	createdAt: '4 Mar 2026',
	mark: [{ label: 'Average cost', value: '$182.10' }],
	sections: [{ heading: 'Business', paragraphs: ['Devices bring the customer in.'] }],
	verdict: 'Hold.',
	footer: 'Not financial advice.',
	sources: [{ label: 'Annual report', meta: 'AAPL, 2026-03-04', url: '' }],
	bookmarked: false
};

const indicator = (label: string) => ({
	label,
	value: '3.41%',
	asOf: '2026-05-01',
	detail: '+0.03 vs prior',
	covered: true
});

export const economy = (section: string) => ({
	section,
	activePath: '/economy',
	country: 'US',
	countryQuery: '',
	errorMessage: '',
	asOf: '2026-11-01',
	updatedAt: '2026-12-31T23:46:11Z',
	source: 'BLS/BEA via FRED',
	currency: 'USD',
	coverage: ['inflation'],
	missing: ['unemployment'],
	notes: 'Figures are revised after release.',
	headline: {
		name: 'CPI (official, BLS)',
		nowValue: '3.73%',
		officialValue: '3.70%',
		gap: '+0.03 pp',
		hasOfficial: true
	},
	gauges: [
		{ name: 'Trimmed Mean CPI (Cleveland Fed)', nowValue: '3.02%' },
		{ name: 'PCE', nowValue: '3.75%' }
	],
	movers: [{ category: 'Used Vehicles', changeYoY: '-4.92%', direction: 'down' }],
	hasNextPrint: true,
	nextPrint: {
		date: '2027-01-13',
		daysRemaining: 'Next CPI print in 12 days',
		forecast: '',
		consensus: '',
		lastOfficial: ''
	},
	trend: {
		points: '0,200 1000,40',
		startLabel: '2026-02-01',
		endLabel: '2026-07-01',
		minLabel: '1.7%',
		maxLabel: '1.8%'
	},
	components: [
		{ category: 'Shelter: Owned', macroCategory: '', rate: '+3.5%', weight: '26.5% basket weight' }
	],
	items: [{ name: 'Gasoline (regular, gallon)', emoji: '', value: '$3.12', change: '+21.3% YoY' }],
	personal: {
		hasRate: true,
		rate: '3.10%',
		officialRate: '3.73%',
		comparison: 'Below the official rate',
		annualImpact: '$412.00',
		monthlySpend: '$1,107.00',
		coverage: '82%',
		coverageValue: 82,
		mappedSpend: '$10,900.00',
		totalSpend: '$13,290.00',
		expenseCount: 214,
		periodMonths: 12,
		components: [
			{
				category: 'Food at Home',
				macroCategory: 'Food',
				rate: '+3.1%',
				weight: '',
				spend: '$300.00'
			}
		]
	},
	indicators: [indicator('Core PCE'), indicator('2Y yield'), indicator('10Y yield')],
	riskLabel: 'moderate',
	officialRecession: false,
	yieldCurveSpread: '+0.55 pp',
	institution: 'Federal Reserve',
	inflationTarget: '2%',
	distanceToTarget: '+1.41 pp',
	stance: 'neutral',
	hasMeeting: true,
	meeting: {
		label: 'Next meeting 2027-01-26 – 2027-01-27',
		daysRemaining: 'in 25 days',
		hasOdds: false,
		odds: []
	}
});

const mover = (symbol: string) => ({
	symbol,
	name: 'Jinxin Technology Holding Company American Depositary Shares',
	price: '5.25',
	change: '+763.34%',
	changePct: 763.34
});

export const overview = {
	indices: ['S&P 500', 'Nasdaq 100', 'Dow Jones'].map((label) => ({
		label,
		price: '6,123.45',
		changePct: 0.4,
		change: '+0.40%',
		isProxy: true,
		proxy: 'SPY'
	})),
	gainers: [mover('WNW'), mover('COPR')],
	losers: [mover('SLXN'), mover('MNTK')],
	heatmapTiles: [],
	asOf: '2027-01-01T04:37:18Z'
};

export const congress = {
	loadError: false,
	pilotsEnabled: true,
	trades: [
		{
			politician: 'Alexandria Example-Longname',
			chamber: 'House',
			type: 'Purchase',
			amountRange: '$1,000,001 - $5,000,000',
			transactionDate: '4 Mar 2026',
			disclosureDate: '18 Mar 2026',
			symbol: 'AAPL',
			symbolHref: '/portfolio/aapl'
		}
	]
};

export const earnings = {
	weekLabel: 'Dec 28 – Jan 1, 2027',
	prevHref: '?week=1',
	nextHref: '?week=2',
	thisWeekHref: '?',
	scope: 'all',
	allHref: '?scope=all',
	mineHref: '?scope=mine',
	rowCount: 1,
	loadError: false,
	days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((label, i) => ({
		label,
		dateLabel: 'Dec 28',
		isoDate: `2026-12-2${8 + (i % 2)}-${i}`,
		isToday: i === 0,
		rows:
			i === 0
				? [
						{
							symbol: 'AAPL',
							company: 'Apple Inc.',
							detailURL: '/portfolio/aapl',
							epsEstimate: '$2.10',
							revenueEstimate: '$118.4B',
							isMine: true
						}
					]
				: []
	}))
};

const coin = (symbol: string) => ({
	id: symbol,
	symbol,
	name: 'Wrapped Liquid Staked Ether',
	sector: 'Layer 1',
	price: 91234.56,
	marketCap: 1_800_000_000_000,
	changePct: symbol === 'BTC' ? 2.4 : -3.1,
	athChangePct: -12.5,
	athDate: '2026-10-06',
	atlChangePct: 250,
	sparkline7d: [1, 2, 3]
});

export const cryptoResponse = {
	timeframe: '1d',
	supportedTimeframes: ['1d', '1w'],
	source: 'stub',
	asOf: '2027-01-01T04:00:00Z',
	isStale: false,
	colorMode: 'performance',
	colorScaleMaxPct: 10,
	attribution: 'Data by stub',
	summary: {
		totalMarketCap: 3_200_000_000_000,
		btcDominancePct: 56.2,
		advancers: 60,
		decliners: 40
	},
	coins: [coin('BTC'), coin('ETH')],
	gainers: [coin('BTC')],
	losers: [coin('ETH')],
	athBoard: { recentAths: [coin('BTC')], nearAth: [coin('ETH')], deepestDrawdowns: [] }
};

export const crypto = (tab: string) => ({
	tab,
	markets: tab === 'market' || tab === 'bubbles' ? { view: tab, tf: '1d', size: 'cap' } : null,
	snapshotFromMarkets: true,
	activePath: tab === 'overview' ? '/crypto' : `/crypto/${tab}`,
	hasLoadError: false,
	errorMessage: '',
	assets: [
		{ symbol: 'BTC', name: 'Bitcoin', price: '$91,234.56', changePct: '+2.4%', changeClass: '' }
	],
	holdings: [{ id: 'h1', symbol: 'BTC', name: 'Bitcoin', quantity: '0.25', avgCost: '$61,000.00' }],
	news: [
		{ title: 'A headline', summary: 'A summary.', url: '', source: 'wire', date: '31 Dec 2026' }
	],
	portfolioValue: '$22,808.64',
	holdingCount: 1
});

export const coinPage = {
	symbol: 'BTC',
	name: 'Bitcoin',
	price: '$91,234.56',
	change: '+2.40%',
	changeClass: '',
	range: '1M',
	ranges: ['1W', '1M', '1Y'],
	chart: null,
	stats: [
		{ label: 'Day high', value: '$92,000.00' },
		{ label: 'Market cap', value: '$1.80T' }
	],
	errorMessage: ''
};

export const holding = {
	itemID: 'h1',
	symbol: 'BTC',
	name: 'Bitcoin',
	quantity: '0.25',
	avgCost: '61000',
	assets: [],
	isEdit: true,
	error: ''
};

export const deepDive = {
	title: 'Stock Scorecard',
	description: 'Comprehensive metrics for individual holdings.',
	dataAvailable: true,
	calendar: [],
	sectors: [],
	stocks: [
		{ symbol: 'AAPL', marketValue: '$12,345.60', unrealizedPnlPercent: '+4.2%', positive: true }
	]
};

export const calendarReport = {
	...deepDive,
	title: 'Calendar Performance',
	calendar: [{ date: '2026-09-30', pnlPercent: '+1.2%', positive: true }],
	stocks: []
};
