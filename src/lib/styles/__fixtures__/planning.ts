// Made-up data for the Planning, Tax and Tools pages, for layout specs.
const usd = (amount: number) => ({ amount, currency: 'USD' });

const chart = (id: string) => ({
	id,
	labels: ['2027', '2028', '2029'],
	series: [{ name: 'Balance', values: [10000, 15500, 21800] }]
});

export const growVM = {
	draft: {
		initialAmount: '10000',
		monthlyContribution: '400',
		years: '20',
		returnPercent: '7',
		contributionGrowth: '0',
		inflationPercent: '2',
		adjustForInflation: false
	},
	currency: 'USD',
	prefilled: true,
	result: {
		endingValue: '$248,690',
		endingValueReal: '$167,360',
		totalContributed: '$106,000',
		totalGrowth: '$142,690',
		growthShare: '57%',
		years: [{ year: '1', contributed: '$14,800', balance: '$15,500', growth: '$700' }],
		sensitivity: [{ rate: '7%', endingValue: '$248,690', isBase: true }],
		notes: ['Returns are the same every year.'],
		showReal: false
	},
	chart: chart('grow-chart'),
	error: '',
	notice: 'Nothing was saved.'
};

export const retireVM = {
	draft: {
		currentAge: '40',
		retirementAge: '60',
		longevityAge: '90',
		monthlyCost: '2500',
		monthlyHousing: '800',
		housingEndsAtAge: '70',
		monthlyOther: '200',
		inflationPercent: '2',
		withdrawalRate: '4',
		returnPercent: '6',
		initialAmount: '20000',
		monthlyContribution: '500'
	},
	currency: 'USD',
	prefilledCost: false,
	prefilledValue: false,
	prefilledHousing: false,
	noBudget: true,
	result: {
		needHeadline: '$1,250,000',
		willHave: '$910,000',
		gap: '$340,000',
		gapTone: 'negative' as const,
		verdict: 'Not yet on track.',
		annualSpending: '$50,000',
		runwayYears: '30',
		shortfallAge: '82',
		probability: '64%',
		levers: [{ label: 'Save $300 more a month', detail: 'closes the gap' }],
		depletion: [{ age: '60', spending: '$50,000', balance: '$860,000' }],
		notes: ['Housing stops at 70.']
	},
	chart: chart('retire-chart'),
	error: '',
	notice: ''
};

export const simulatorVM = {
	draft: {
		name: 'Untitled simulation',
		targetCapital: 10000,
		baseCurrency: 'USD',
		legs: [
			{ symbol: 'VWCE.DE', targetBasisPoints: 6000 },
			{ symbol: 'AAPL', targetBasisPoints: 3000 }
		],
		fractionalSharesEnabled: false
	},
	portfolios: [{ id: 'p1', name: 'Long term retirement portfolio' }],
	result: {
		currency: 'USD',
		totalCashNeeded: 9742.18,
		leftoverCash: 257.82,
		cashBasisPoints: 258,
		wholeShares: true,
		warnings: [],
		trades: [
			{ symbol: 'VWCE.DE', side: 'buy', quantity: 48, price: 124.62, notional: 5981.76 },
			{ symbol: 'AAPL', side: 'buy', quantity: 13, price: 289.26, notional: 3760.42 }
		],
		diff: [{ symbol: 'AAPL', currentBasisPoints: 1200, targetBasisPoints: 3000 }]
	},
	error: '',
	notice: ''
};

const run = (id: string, state: 'completed' | 'failed') => ({
	id,
	userId: 'u',
	scenario: {},
	snapshot: {},
	state,
	progress: state === 'completed' ? 1 : 0.4,
	seed: '1',
	deduplicationHash: 'h',
	engineVersion: '1',
	catalogVersion: '1',
	result:
		state === 'completed'
			? {
					portfolio_change_percent: -0.231,
					maximum_drawdown: -0.31,
					goal_delay_months: 14,
					contribution_delta: 420,
					recovery_months: 22,
					expense_impact_monthly: 180,
					goal_probability: 0.62
				}
			: undefined,
	errorMessage: state === 'failed' ? 'The run failed.' : null
});

export const scenarioData = {
	errorMessage: '',
	workspace: {
		catalog: {
			version: '1',
			historicalScenarios: [
				{
					id: 'gfc',
					name: 'Global financial crisis',
					startDate: '2008-09-01',
					endDate: '2009-03-09'
				}
			]
		},
		runs: [run('a', 'completed'), run('b', 'completed'), run('c', 'failed')],
		portfolios: [{ id: 'p1', name: 'Long term retirement portfolio' }],
		goals: [],
		scenarios: [
			{
				id: 's1',
				name: 'A rate shock',
				kind: 'custom',
				isSaved: true,
				portfolioListId: 'p1',
				configuration: { rate: 0.02 }
			}
		],
		holdings: [{ id: 'h1', symbol: 'AAPL', category: 'stock' }],
		cryptoHoldings: [{ id: 'c1', symbol: 'BTC', quantity: 0.2 }],
		riskProfiles: [{ id: 'r1', holdingId: 'h1', assetCategory: 'stock' }]
	}
};

export const snapshot = { id: 'snap', warnings: ['Price is a day old.'], payload: { a: 1 } };

export const chartSearch = {
	query: 'app',
	results: [
		{
			symbol: 'AAPL',
			name: 'Apple Inc. Common Stock with a very long registered company name',
			exchange: 'NASDAQ',
			href: '#aapl'
		},
		{ symbol: 'APP', name: 'AppLovin', exchange: 'NASDAQ', href: '#app' }
	]
};

const opportunity = {
	id: 'o1',
	accountId: 'acc',
	instrumentId: 'i1',
	symbol: 'VWCE.DE',
	instrumentType: 'etf',
	status: 'actionable',
	supportLevel: 'supported',
	marketValue: usd(5200),
	unrealizedLoss: usd(1234.5),
	estimatedTaxBenefit: usd(345.6),
	eligibleQuantity: 10,
	holdingPeriod: 'long_term',
	warnings: [],
	confidence: 0.8,
	replacementCandidates: [{ instrumentId: 'i2', symbol: 'IWDA', score: 0.9 }]
};

export const taxVM = (jurisdiction: string, isPro = true) => ({
	jurisdiction,
	taxYear: 2027,
	isPro,
	errorMessage: '',
	accountFilter: '',
	assetFilter: '',
	statusFilter: '',
	assetClasses: ['etf'],
	dashboard: {
		summary: {
			embeddedUnrealizedLiability: usd(12345.6),
			harvestableLosses: usd(1234.5),
			estimatedNetBenefit: usd(345.6)
		},
		taxDrag: {
			projectedYearEndTax: usd(2345.7),
			yearToDateTax: usd(1200),
			components: [
				{ id: 'a', label: 'Dividends', projectedYearEnd: usd(900), dataQuality: 'Estimated' },
				{ id: 'b', label: 'Realised gains', projectedYearEnd: usd(1445.7), dataQuality: 'Actual' }
			]
		},
		assumptions: ['Rates of the chosen year.'],
		disclaimer: 'Not tax advice.',
		opportunities: [opportunity],
		locationOpportunities: [
			{
				id: 'l1',
				title: 'Move the bond fund',
				confidence: 0.7,
				supportLevel: 'estimate_only',
				annualSavings: usd(120),
				immediateTaxCost: usd(40)
			}
		]
	},
	context: {
		defaultReportingCurrency: 'USD',
		profile: null,
		accounts: [{ id: 'acc', displayName: 'Brokerage', baseCurrency: 'EUR', kind: 'taxable' }],
		instruments: [
			{
				id: 'i1',
				symbol: 'VWCE.DE',
				listingExchange: 'XETRA',
				marketAdmissionStatus: 'unknown',
				fundClassification: 'equity'
			}
		],
		fundLots: [
			{ id: 'lot', accountId: 'acc', instrumentId: 'i1', openedAt: '2026-03-04T10:00:00Z' }
		]
	},
	carryforwards: {
		asOfTaxYear: 2027,
		totalAvailable: usd(1500),
		balances: [
			{
				id: 'c',
				sourceTaxYear: 2025,
				category: 'stock',
				expiresAfterTaxYear: 2030,
				originalAmount: usd(2000),
				remainingAmount: usd(1500),
				applications: [{ id: 'x', targetTaxYear: 2026, amount: usd(500) }]
			}
		]
	},
	notifications: { enabled: true, minimumBenefit: 250, cooldownDays: 7 },
	reports: [{ id: 'r', taxYear: 2026, format: 'pdf', status: 'ready' }],
	actionPlans: [
		{
			id: 'plan',
			createdAt: '2026-11-30T23:30:00Z',
			status: 'accepted',
			legs: [{ id: 'g' }],
			rebalancingPlanIds: []
		}
	]
});

export const taxScenario = {
	id: 'sc',
	baseline: { currentYearTax: usd(2400) },
	harvestNow: { currentYearTax: usd(2000) },
	estimatedNetBenefit: usd(400),
	warnings: ['Mind the wash-sale window.'],
	assumptions: [],
	currentYearTaxReduction: usd(400),
	deferredTaxLiability: usd(100),
	estimatedTransactionCosts: usd(12),
	allocationImpacts: [
		{
			maximumWeightChange: 0.04,
			changes: [{ symbol: 'VWCE.DE', beforeWeight: 0.4, afterWeight: 0.36 }]
		}
	]
};

export const locationScenario = {
	id: 'ls',
	annualSavings: usd(120),
	immediateTaxCost: usd(40),
	opportunities: [{ id: 'l', legs: [{ id: 'g', side: 'sell', symbol: 'BND', notional: usd(900) }] }]
};

export const actionPlan = {
	id: 'p',
	status: 'accepted',
	legs: [
		{
			id: 'g',
			side: 'sell',
			symbol: 'VWCE.DE',
			notional: usd(1234.5),
			lotIds: ['a'],
			status: 'open'
		}
	],
	steps: [{ id: 's', order: 1, title: 'Sell the lot', detail: 'At your broker.' }],
	rebalancingPlanIds: [],
	disclaimer: 'Not an order.'
};

export const filingVM = {
	taxYear: 2026,
	years: [2026, 2025],
	jurisdiction: 'PT',
	isPro: true,
	preview: {
		formName: 'Anexo J',
		jurisdiction: 'PT',
		rulePackVersion: '2026.1',
		reportingCurrency: 'EUR',
		summary: { totalGain: 1234.5, totalDividendsGross: 200 },
		sections: [
			{
				id: 'gains',
				title: 'Capital gains',
				columns: ['Country', 'Acquired', 'Realised', 'Acquisition value', 'Realisation value'],
				rows: [['US', '2025-01-02', '2026-03-04', '1000.00', '2234.50']],
				notes: ['One row per lot.']
			}
		],
		unsupportedCount: 1,
		disclaimer: 'Check with a professional.'
	},
	profileIncomplete: false,
	unsupported: false,
	errorMessage: '',
	taxPackURL: '',
	provisional: true
};

const row = (id: string, ticker: string) => ({
	id,
	ticker,
	currency: 'USD',
	currencySymbol: '$',
	isFirst: true,
	isLast: false,
	isSample: false,
	isPro: true,
	sharesOutstanding: '10,600,000,000',
	terminalShareCount: '11,000,000,000',
	terminalMarketCap: '10,000,000,000,000',
	valueWanted: '1,000,000',
	sharesOwned: '120',
	currentSharePrice: '231.40',
	sharesOutstandingCompact: '10.6B',
	terminalShareCountCompact: '11B',
	terminalMarketCapCompact: '$10T',
	valueWantedCompact: '$1M',
	valid: true,
	terminalSharePrice: '$909.09',
	sharesNeeded: '1,100.00',
	sharesNeededWhole: '1,100',
	progressPct: 10.9,
	progressLabel: '10.9%',
	stillNeeded: '980.00',
	stillNeededWhole: '980',
	gapValueAtTerminal: '$890,909',
	capitalAtTodayPrice: '$226,772',
	scenarioError: '',
	fieldError: ''
});

export const terminalVM = {
	loadError: false,
	currency: 'USD',
	currencySymbol: '$',
	rows: [row('a', 'AMZN')],
	footer: {
		visible: true,
		totalValueWanted: '$1,000,000',
		totalStillNeeded: '$890,909',
		totalCapitalToday: '$226,772',
		pricedNote: 'All rows priced.'
	},
	showSample: false,
	sample: null,
	create: {
		open: true,
		ticker: '',
		terminalShareCount: '',
		terminalMarketCap: '',
		valueWanted: '',
		sharesOwned: '',
		idempotencyKey: 'k',
		error: ''
	},
	notice: '',
	isPro: true,
	copy: {
		title: 'Terminal position sizing',
		subtitle: 'How many shares that target is.',
		disclaimer: 'Not advice.'
	},
	autobuys: {
		items: [
			{
				id: 'b',
				label: 'Monthly index buy',
				ticker: 'VWCE.DE',
				amount: '200',
				amountLabel: '$200.00',
				cadence: 'monthly',
				cadenceLabel: 'Monthly',
				percent: '',
				monthlyEquivalent: '$200.00',
				active: true,
				needsBase: false
			}
		],
		monthlyTotal: '$200.00',
		currencySymbol: '$',
		form: {
			id: '',
			label: '',
			ticker: '',
			amount: '',
			cadence: 'monthly',
			percent: '',
			idempotencyKey: 'k2',
			error: ''
		},
		editingID: '',
		editForm: null,
		notice: '',
		loadError: false
	}
};
