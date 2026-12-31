import { axisTicks } from './change.js';
import { describe, expect, it } from 'vitest';
import type { components } from '#lib/api/schema.js';
import { translator } from '#lib/i18n/index.js';
import {
	buildHoldingsHeroVM,
	holdingsFigures,
	unpricedNote,
	type HoldingsHeroInput
} from './hero-vm.js';

type Performance = components['schemas']['PortfolioPerformanceResponse'];
type Summary = components['schemas']['PortfolioSummaryResponse'];

const now = new Date('2026-11-24T12:00:00Z');

const freshPoints = [
	{ date: '2025-11-24', value: 80000 },
	{ date: '2026-05-24', value: 90000 },
	{ date: '2026-11-23', value: 96000 }
];
const stalePoints = [
	{ date: '2026-11-05', value: 810.19 },
	{ date: '2026-11-08', value: 870.5 },
	{ date: '2026-11-11', value: 919.06 }
];

function performance(baseCurrency: string, points = freshPoints): Performance {
	return { baseCurrency, points, changes: {} };
}

function summary(
	baseCurrency: string,
	allocation: Summary['allocation'],
	totalValue = 48432.05
): Summary {
	return {
		baseCurrency,
		totalValue,
		totalCost: 40000,
		unrealizedPnl: 8432.05,
		realizedPnl: 0,
		cashBalance: 2116,
		allocation
	};
}

function input(over: Partial<HoldingsHeroInput> = {}): HoldingsHeroInput {
	return {
		performance: performance('USD'),
		summary: summary('USD', [
			{ symbol: 'VST', value: 46316.05, currency: 'USD' },
			{ symbol: 'CASH', value: 2116, currency: 'USD' }
		]),
		costBasis: 40000,
		holdings: [],
		accountCurrency: { currency: 'USD', mixed: false },
		range: '1M',
		portfolioID: '',
		locale: 'en',
		now,
		t: translator('en'),
		...over
	};
}

describe('buildHoldingsHeroVM', () => {
	it('prints the total in the data currency and the locale separators', () => {
		const vm = buildHoldingsHeroVM(
			input({
				performance: performance('EUR'),
				summary: null,
				portfolioID: 'p1',
				costBasis: 48432.05 - 2116,
				locale: 'pt-PT',
				t: translator('pt-PT')
			})
		);
		expect(vm.totalValue).toContain('€');
		expect(vm.totalValue).toContain(',');
		expect(vm.totalValue).not.toContain('$');
		expect(vm.currency).toBe('EUR');
	});

	it('prefers the summary currency for the figure it prints', () => {
		const vm = buildHoldingsHeroVM(
			input({
				summary: summary('EUR', [{ symbol: 'ASML', value: 48432.05, currency: 'EUR' }]),
				performance: performance('EUR'),
				portfolioID: 'p1',
				locale: 'pt-PT',
				t: translator('pt-PT')
			})
		);
		expect(vm.totalValue).toBe('48 432,05 €');
	});

	it('never prints a dollar sign when no currency is known', () => {
		const vm = buildHoldingsHeroVM(
			input({
				performance: null,
				summary: null,
				costBasis: 1234,
				accountCurrency: { currency: null, mixed: false }
			})
		);
		expect(vm.totalValue).toBe('1,234.00 —');
		expect(vm.currency).toBeNull();
	});

	it('hides a stale change and says how old the prices are', () => {
		const vm = buildHoldingsHeroVM(input({ performance: performance('USD', stalePoints) }));
		expect(vm.delta).toBeNull();
		expect(vm.asOfCaption).toContain('11');
		expect(vm.asOfCaption).toBe('Prices as of 11 Nov 2026');
		expect(vm.chart).toBeNull();
	});

	it('subtotals by each holding’s quote currency (allocation rows all carry the base, API B3)', () => {
		const vm = buildHoldingsHeroVM(
			input({
				portfolioID: 'p1',
				summary: summary('USD', [
					{ symbol: 'ASML', value: 61210.4, currency: 'USD' },
					{ symbol: 'VST', value: 35514.22, currency: 'USD' }
				]),
				holdings: [
					{ currency: 'EUR', value: 61210.4 },
					{ currency: 'USD', value: 35514.22 }
				]
			})
		);
		expect(vm.totalValue).toBe('');
		expect(vm.subtotals).toEqual(['€61,210.40', '$37,630.22']);
		expect(vm.mixedCaption).not.toBeNull();
		expect(vm.delta).toBeNull();
		expect(vm.chart).toBeNull();
	});

	it('keeps one total when every holding is in the base currency', () => {
		const vm = buildHoldingsHeroVM(
			input({
				portfolioID: 'p1',
				holdings: [
					{ currency: 'USD', value: 46316.05 },
					{ currency: null, value: 1 }
				]
			})
		);
		expect(vm.subtotals).toBeNull();
		expect(vm.totalValue).toBe('$48,432.05');
	});

	it('never trusts the unscoped summary currency (a backend "USD" default)', () => {
		const vm = buildHoldingsHeroVM(
			input({ portfolioID: '', accountCurrency: { currency: 'EUR', mixed: false } })
		);
		expect(vm.currency).toBe('EUR');
		expect(vm.totalValue).toBe('€48,432.05');
	});

	it('subtotals when the account’s portfolios differ in currency', () => {
		const vm = buildHoldingsHeroVM(
			input({
				portfolioID: '',
				accountCurrency: { currency: null, mixed: true },
				holdings: [{ currency: 'USD', value: 46316.05 }]
			})
		);
		expect(vm.totalValue).toBe('');
		expect(vm.subtotals).toEqual(['$46,316.05', '2,116.00\u00a0\u2014']);
	});

	// The links themselves (and the portfolio param surviving a click) are
	// vigil.RangeControl's, tested in RangeControl.spec.ts.
	it('carries the range on screen', () => {
		const vm = buildHoldingsHeroVM(input({ portfolioID: 'p2', range: '3M' }));
		expect(vm.range).toBe('3M');
	});

	it('labels the change with the range it was measured over', () => {
		const vm = buildHoldingsHeroVM(input({ range: '1Y', summary: summary('USD', [], 96000) }));
		expect(vm.delta).not.toBeNull();
		expect(vm.delta!.basis).toBe('1 year');
		expect(vm.delta!.basis).not.toContain('previous close');
		expect(vm.delta!.direction).toBe('up');
		expect(vm.delta!.text).toBe('+$16,000.00 (+20.0%)');
		expect(vm.chartSummary).toBe('Portfolio up 20.0% over 1 year');
		expect(vm.asOfCaption).toBeNull();
		expect(vm.chart?.values).toEqual([80000, 90000, 96000, 96000]);
	});

	it('dates a change whose history is shorter than the range', () => {
		const tenDays = [
			{ date: '2026-11-14', value: 100 },
			{ date: '2026-11-19', value: 105 },
			{ date: '2026-11-23', value: 110 }
		];
		const vm = buildHoldingsHeroVM(
			input({
				range: '1Y',
				performance: performance('USD', tenDays),
				summary: summary('USD', [], 110)
			})
		);
		expect(vm.delta!.basis).toBe('since 14 Nov 2026');
		expect(vm.chartSummary).toBe('Portfolio up 10.0% since 14 Nov 2026');
	});

	it('draws no line and no change from fewer than 3 points', () => {
		const vm = buildHoldingsHeroVM(
			input({ performance: performance('USD', freshPoints.slice(2)) })
		);
		expect(vm.delta).toBeNull();
		expect(vm.chart).toBeNull();
		expect(vm.historyNote).not.toBeNull();
	});

	it('labels cost as cost when the summary is missing', () => {
		const vm = buildHoldingsHeroVM(input({ summary: null }));
		expect(vm.heroLabel).toBe('Portfolio value at cost');
	});
});

describe('buildHoldingsHeroVM: change is measured to the value shown', () => {
	const recorded = [
		{ date: '2026-10-25', value: 18881.4 },
		{ date: '2026-11-10', value: 18500 },
		{ date: '2026-11-23', value: 18247.37 }
	];
	const live = (over: Partial<HoldingsHeroInput> = {}) =>
		buildHoldingsHeroVM(
			input({
				performance: performance('USD', recorded),
				summary: summary('USD', [], 18153.92),
				...over
			})
		);

	it('ends the line at the value shown and measures the change to it', () => {
		const vm = live();
		expect(vm.totalValue).toBe('$18,153.92');
		expect(vm.delta?.text).toBe('\u2212$727.48 (\u22123.9%)');
		expect(vm.delta?.direction).toBe('down');
		expect(vm.chart?.values).toEqual([18881.4, 18500, 18247.37, 18153.92]);
		expect(vm.chartSummary).toBe('Portfolio down 3.9% over 1 month');
		expect(vm.unpricedNote).toBeNull();
	});

	it('replaces a point recorded today', () => {
		const vm = live({
			performance: performance('USD', [...recorded, { date: '2026-11-24', value: 17000 }])
		});
		expect(vm.chart?.values).toEqual([18881.4, 18500, 18247.37, 18153.92]);
	});

	it('draws a trend from two recorded points and today', () => {
		const vm = live({ performance: performance('USD', recorded.slice(1)) });
		expect(vm.chart?.values).toEqual([18500, 18247.37, 18153.92]);
		expect(vm.historyNote).toBeNull();
	});

	it('does not let today make a stale history look fresh', () => {
		const vm = live({ performance: performance('USD', stalePoints) });
		expect(vm.delta).toBeNull();
		expect(vm.chart).toBeNull();
		expect(vm.asOfCaption).toBe('Prices as of 11 Nov 2026');
	});

	it('claims no change and adds no point without a summary', () => {
		const vm = live({ summary: null });
		expect(vm.heroLabel).toBe('Portfolio value at cost');
		expect(vm.delta).toBeNull();
		expect(vm.chartSummary).toBe('Portfolio performance');
		expect(vm.chart?.values).toEqual([18881.4, 18500, 18247.37]);
	});

	it('claims no change while a holding has no price', () => {
		const vm = live({ summary: { ...summary('USD', [], 18153.92), unpriced: ['BND'] } });
		expect(vm.totalValue).toBe('$18,153.92');
		expect(vm.unpricedNote).toBe('Without BND: it has no price right now');
		expect(vm.delta).toBeNull();
		expect(vm.chart?.values).toEqual([18881.4, 18500, 18247.37]);
		expect(vm.chartSummary).toBe('Portfolio performance');
	});

	it.each([
		[['BND'], 'Without BND: it has no price right now'],
		[['BND', 'VXUS'], 'Without BND and VXUS: they have no price right now'],
		[['BND', 'VXUS', 'VST'], 'Without 3 holdings that have no price right now']
	])('names what the total leaves out: %s', (unpriced, note) => {
		expect(live({ summary: { ...summary('USD', []), unpriced } }).unpricedNote).toBe(note);
	});

	it('says so in Portuguese, and keeps the note when history is stale', () => {
		const vm = live({
			performance: performance('USD', stalePoints),
			summary: { ...summary('USD', []), unpriced: ['BND'] },
			t: translator('pt-PT'),
			locale: 'pt-PT'
		});
		expect(vm.unpricedNote).toBe('Sem BND: não tem preço de momento');
	});
});

describe('holdingsFigures: unrealized gain and today', () => {
	const MINUS = '−';
	const base = {
		summary: {
			...summary('USD', [], 2100),
			totalCost: 1600,
			unrealizedPnl: 400,
			cashBalance: 100,
			dayChange: -21
		},
		currency: 'USD',
		mixed: false,
		priced: ['AAA', 'BBB'],
		pnl: new Map([
			['AAA', { dayChange: -30 }],
			['BBB', { dayChange: 9 }]
		]),
		locale: 'en' as const
	};

	it('gives both amounts and percents', () => {
		expect(holdingsFigures(base)).toEqual({
			unrealized: { amount: '+$400.00', percent: '+25.00%', direction: 'up' },
			// Against yesterday's close: 2100 + 21.
			today: { amount: `${MINUS}$21.00`, percent: `${MINUS}0.99%`, direction: 'down' }
		});
	});

	it('takes today from the summary, not from a sum of rows', () => {
		const vm = holdingsFigures({ ...base, summary: { ...base.summary, dayChange: 0 } });
		expect(vm.today).toEqual({ amount: '$0.00', percent: '0.00%', direction: 'flat' });
	});

	it('knows nothing of today when a priced holding has no previous close', () => {
		for (const pnl of [new Map([['AAA', { dayChange: -30 }]]), null]) {
			const vm = holdingsFigures({ ...base, pnl });
			expect(vm.today).toBeNull();
			expect(vm.unrealized).not.toBeNull();
		}
		expect(
			holdingsFigures({ ...base, summary: { ...base.summary, dayChange: undefined } }).today
		).toBeNull();
	});

	it('is not held back by a holding the figures leave out for want of a price', () => {
		expect(holdingsFigures({ ...base, priced: ['AAA'] }).today?.amount).toBe(`${MINUS}$21.00`);
	});

	it('has no percent without a cost', () => {
		const vm = holdingsFigures({ ...base, summary: { ...base.summary, totalCost: 0 } });
		expect(vm.unrealized).toEqual({ amount: '+$400.00', percent: null, direction: 'up' });
	});

	it.each([
		['more than one currency', { mixed: true }],
		['no summary', { summary: null }],
		['no holding with a price', { priced: [] }]
	])('gives neither figure with %s', (_, over) => {
		expect(holdingsFigures({ ...base, ...over })).toEqual({ unrealized: null, today: null });
	});
});

describe('the unpriced note in European Portuguese', () => {
	it('names two holdings, and counts three or more', () => {
		const t = translator('pt-PT');
		expect(unpricedNote(['AAA', 'BBB'], t)).toBe('Sem AAA e BBB: não têm preço de momento');
		expect(unpricedNote(['AAA', 'BBB', 'CCC'], t)).toBe(
			'Sem 3 posições que não têm preço de momento'
		);
	});
});

describe('the chart’s date labels', () => {
	it('follow the page language', () => {
		const labels = (locale: 'en' | 'pt-PT') =>
			buildHoldingsHeroVM(input({ locale, t: translator(locale) })).chart!.labels[0];
		expect(labels('en')).toBe("Nov 24, '25");
		expect(labels('pt-PT')).toBe("24 nov '25");
	});
});

describe('the chart’s value axis', () => {
	it.each([
		[[13_836, 18_990], { min: 12_000, max: 20_000, interval: 2000 }],
		[[17_100, 18_350], { min: 17_000, max: 18_500, interval: 500 }],
		[[96, 104], { min: 96, max: 104, interval: 2 }]
	])('takes about five grid lines for %j', (values, ticks) => {
		expect(axisTicks(values)).toEqual(ticks);
	});

	it('leaves a flat line to the chart’s own axis', () => {
		expect(axisTicks([50, 50])).toEqual({});
	});
});
