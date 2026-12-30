import type { RequestEvent } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compactMoney } from '#lib/money.js';
import { emptyDetailViewModel, loadStockDetailViewModel } from './detail.server.js';
import { marketCapText, newestFirst } from './figures.js';
import { loadStockDetailQuote } from './fragments.server.js';
import HeroCard from './tabs/HeroCard.svelte';

const api = vi.hoisted(() => ({ responses: new Map<string, unknown>() }));

vi.mock('#lib/server/api.js', () => ({
	apiJSON: vi.fn<(event: unknown, method: string, path: string) => Promise<unknown>>(
		(_event, _method, path) => Promise.resolve(api.responses.get(path))
	),
	apiFetch: vi.fn<() => void>(),
	isAPIError: () => false
}));

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
// The hero renders from the page's values; the poll is not under test here.
vi.mock('@tanstack/svelte-query', () => ({ createQuery: () => ({ data: undefined }) }));

const MINUS = '−';

const event = { locals: { locale: 'en' } } as unknown as RequestEvent;

const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}`;
const ascending20 = Array.from({ length: 20 }, (_, i) => ({ date: day(i + 1), close: 100 + i }));
const descending20 = ascending20.toReversed();

beforeEach(() => {
	api.responses = new Map<string, unknown>([
		[
			'/v1/stocks',
			[
				{
					id: '00000000-0000-0000-0000-0000000000aa',
					symbol: 'ASML',
					shares: 10,
					buyPrice: 600,
					buyDate: '2026-01-02',
					category: 'stock'
				}
			]
		],
		['/v1/market/profile/ASML', { currency: 'EUR', marketCapitalization: 3404400.15 }],
		[
			'/v1/market/details',
			{ symbol: 'ASML', company: 'ASML', latestPrice: 650.5, changePercent: -1.84 }
		],
		['/v1/market/returns/ASML', { threeMonth: -4.5, sixMonth: 2, yearToDate: null }],
		[
			'/v1/market/quote/batch',
			{ quotes: [{ symbol: 'ASML', currency: 'EUR', c: 650.5, dp: -1.84, t: 0 }] }
		]
	]);
});

describe('market cap', () => {
	it('reads the value as millions', () => {
		expect(marketCapText(3404400.15, 'USD', 'en')).toBe(compactMoney(3.40440015e12, 'USD', 'en'));
		expect(marketCapText(3404400.15, 'USD', 'en')).not.toMatch(/\dM$/);
	});

	it('is a dash when unknown', () => {
		expect(marketCapText(null, 'USD', 'en')).toBe('—');
	});
});

describe('newestFirst', () => {
	it('puts the newest day first, whatever order the API used', () => {
		expect(newestFirst(ascending20).slice(0, 14).at(0)?.date).toBe(ascending20.at(-1)?.date);
		expect(newestFirst(descending20)).toEqual(newestFirst(ascending20));
	});

	it('leaves the input as it was', () => {
		const bars = [...ascending20];
		newestFirst(bars);
		expect(bars).toEqual(ascending20);
	});
});

describe('stock page figures', () => {
	it('prints a euro stock in euros with a real minus sign', async () => {
		const vm = await loadStockDetailViewModel(event, 'ASML', 'overview', '', '', false);
		expect(vm.currentPrice).toBe('€650.50');
		expect(vm.changePercent).toBe(`${MINUS}1.84%`);
		expect(vm.buyPrice).toBe('€600.00');
		expect(vm.costBasis).toBe('€6,000.00');
		expect(vm.positionValue).toBe('€6,505.00');
		expect(vm.marketCap).toBe(compactMoney(3.40440015e12, 'EUR', 'en'));
		expect(vm.return3M).toBe(`${MINUS}4.50%`);
		expect(vm.return6M).toBe('+2.00%');
		expect(vm.returnYTD).toBe('—');
	});

	it('formats the refreshed quote the same way', async () => {
		const quote = await loadStockDetailQuote(event, 'ASML');
		expect(quote).toMatchObject({
			currentPrice: '€650.50',
			changePercent: `${MINUS}1.84%`,
			changeClass: 'negative',
			costBasis: '€6,000.00',
			positionValue: '€6,505.00'
		});
	});

	it('keeps the holding in euros when the refresh gets no quote', async () => {
		api.responses.delete('/v1/market/quote/batch');
		const quote = await loadStockDetailQuote(event, 'ASML');
		expect(quote).toMatchObject({
			currentPrice: 'Pending',
			costBasis: '€6,000.00',
			positionValue: '€6,000.00'
		});
	});

	const quoteInDollars = () =>
		api.responses.set('/v1/market/quote/batch', {
			quotes: [{ symbol: 'ASML', currency: 'USD', c: 650.5, dp: -1.84, t: 0 }]
		});

	const bothPaths = async () => [
		await loadStockDetailViewModel(event, 'ASML', 'overview', '', '', false),
		await loadStockDetailQuote(event, 'ASML')
	];

	it('labels page load and refresh with the listing currency, not the quote one', async () => {
		quoteInDollars();
		for (const figures of await bothPaths()) {
			expect(figures).toMatchObject({
				currentPrice: '€650.50',
				positionValue: '€6,505.00',
				costBasis: '€6,000.00'
			});
		}
	});

	it('names no currency on either path when the profile has none', async () => {
		quoteInDollars();
		api.responses.set('/v1/market/profile/ASML', {});
		for (const figures of await bothPaths()) {
			expect(figures).toMatchObject({
				currentPrice: '650.50\u00a0—',
				positionValue: '6,505.00\u00a0—',
				costBasis: '6,000.00\u00a0—'
			});
		}
	});

	it('shows a dash for a day change it does not have', async () => {
		api.responses.delete('/v1/market/details');
		api.responses.delete('/v1/market/quote/batch');
		for (const figures of await bothPaths()) expect(figures?.changePercent).toBe('—');
	});

	it('leaves an unchanged day uncoloured', () => {
		const vm = { ...emptyDetailViewModel('ASML', ''), changePercent: '0.00%' };
		const dayChange = (changeClass: string) =>
			/aria-label="Day change[\s\S]*?<span class="(command-metric-value[^"]*)"/.exec(
				render(HeroCard, { props: { vm: { ...vm, changeClass } } }).body
			)?.[1];
		expect(dayChange('neutral')).not.toMatch(/is-(positive|negative)/);
		expect(dayChange('positive')).toContain('is-positive');
		expect(dayChange('negative')).toContain('is-negative');
	});

	it('prints compared market caps compactly', async () => {
		api.responses.set('/v1/stocks/ASML/insights', {
			peers: [{ symbol: 'AMAT', companyName: 'Applied' }]
		});
		api.responses.set('/v1/market/compare', [
			{ symbol: 'ASML', marketCap: 3.4e12 },
			{ symbol: 'AMAT' }
		]);
		const vm = await loadStockDetailViewModel(event, 'ASML', 'compare', '', '', true);
		expect(vm.compare.rows.find((row) => row.label === 'Market cap')?.primary).toBe('$3400.00B');
	});

	it('compares over the 14 newest days, drawn oldest first', async () => {
		api.responses.set('/v1/stocks/ASML/insights', {
			peers: [{ symbol: 'AMAT', companyName: 'Applied' }]
		});
		api.responses.set('/v1/market/compare', [{ symbol: 'ASML' }, { symbol: 'AMAT' }]);
		api.responses.set('/v1/market/history', descending20);
		const vm = await loadStockDetailViewModel(event, 'ASML', 'compare', '', '', true);
		// Closes run 100 to 119; the last 14 days are 106 to 119.
		expect(vm.compare.chart?.values).toHaveLength(14);
		expect(vm.compare.chart?.values[0]).toBe(0);
		expect(vm.compare.chart?.values.at(-1)).toBeCloseTo((119 / 106 - 1) * 100);
	});
});
