import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { money, percentPoints, type AppLocale } from '#lib/money.js';
import { tryJSON } from './fetch.server.js';
import type { AllocationViewModel, PortfolioListRowVM, WeightRowVM } from './types.js';

type S = components['schemas'];
/**
 * `value` is in the holding's own currency. `valueInBase` is in the summary's
 * base currency, like its totals, and is null when no exchange rate exists.
 * The generated schema predates the field.
 */
type AllocationItem = S['AllocationItem'] & { valueInBase?: number | null };
type Summary = Omit<S['PortfolioSummaryResponse'], 'allocation'> & { allocation: AllocationItem[] };

/** In the summary's base currency, for the same portfolio. Not in the generated schema. */
interface SectorExposure {
	sectors: { sector: string; value: number; holdings: { symbol: string }[] }[];
}

/** Weights, in percent, from which the page points out concentration. */
const ONE_POSITION_LIMIT = 25;
const TOP_THREE_LIMIT = 60;
const ONE_SECTOR_LIMIT = 35;

const uuidLower = (id: string) => (id ?? '').toLowerCase();

export async function loadAllocationViewModel(
	event: RequestEvent,
	includeSectors: boolean
): Promise<AllocationViewModel> {
	const [summaryRes, listsRes, sectorRes] = await Promise.all([
		tryJSON<Summary>(event, 'GET', '/v1/portfolio/summary'),
		tryJSON<S['PortfolioListResponse'][]>(event, 'GET', '/v1/portfolio/lists'),
		includeSectors
			? tryJSON<SectorExposure>(event, 'GET', '/v1/portfolio/sector-exposure')
			: Promise.resolve(null)
	]);
	return {
		...mapAllocation(summaryRes.data, sectorRes?.data ?? null, event.locals.locale),
		portfolioLists: await loadPortfolioListSummaries(event, listsRes.data ?? []),
		loadError: summaryRes.failed || listsRes.failed || (sectorRes?.failed ?? false)
	};
}

/** A holding's value in the base currency, or null when it cannot be converted. */
function baseValue(item: AllocationItem, base: string): number | null {
	if (item.valueInBase !== undefined) return item.valueInBase;
	return item.currency === base ? item.value : null;
}

export function mapAllocation(
	summary: Summary | null,
	exposure: SectorExposure | null,
	locale: AppLocale
): Omit<AllocationViewModel, 'portfolioLists' | 'loadError'> {
	if (!summary) {
		return {
			totalValue: '',
			currency: null,
			gain: null,
			positionCount: 0,
			positions: [],
			topThree: '',
			sectors: []
		};
	}
	const currency = summary.baseCurrency;
	const items = summary.allocation.map((item) => ({
		item,
		value: baseValue(item, currency),
		// The API adds cash as a row named CASH. That is also a real ticker, so
		// the amount has to match too.
		isCash:
			item.symbol === 'CASH' &&
			summary.cashBalance > 0 &&
			Math.abs(item.value - summary.cashBalance) < 0.01
	}));
	// Holdings that cannot be converted go last: they have no weight to rank by.
	items.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));

	let total = summary.totalValue;
	if (total <= 0) total = items.reduce((sum, row) => sum + (row.value ?? 0), 0);
	const weightOf = (value: number | null) =>
		value === null || total <= 0 ? 0 : (value / total) * 100;

	const sectorOf = new Map<string, string>();
	for (const { sector, holdings } of exposure?.sectors ?? []) {
		if (isKnown(sector)) for (const { symbol } of holdings) sectorOf.set(symbol, sector);
	}

	const holdings = items.filter((row) => !row.isCash);
	const topThree = holdings.slice(0, 3).reduce((sum, row) => sum + weightOf(row.value), 0);
	const positions = items.map(({ item, value, isCash }): WeightRowVM => {
		const weight = weightOf(value);
		return {
			label: isCash ? 'Cash' : item.symbol,
			href: isCash ? '' : `/portfolio/${encodeURIComponent(item.symbol)}`,
			sector: isCash ? '' : (sectorOf.get(item.symbol) ?? ''),
			value:
				value === null ? money(item.value, item.currency, locale) : money(value, currency, locale),
			percent: value === null ? '—' : percentPoints(weight, locale),
			weight,
			over: !isCash && weight >= ONE_POSITION_LIMIT
		};
	});
	// Sectors weigh against the same total as positions, so cash is a row here too.
	// "Funds" holds the funds that span sectors, so a large one is not one sector's risk.
	const sectors = (exposure?.sectors ?? []).map(({ sector, value }): WeightRowVM => {
		const weight = weightOf(value);
		return {
			label: sector,
			href: '',
			sector: '',
			value: money(value, currency, locale),
			percent: percentPoints(weight, locale),
			weight,
			over: weight >= ONE_SECTOR_LIMIT && isKnown(sector) && sector !== 'Funds'
		};
	});
	if (sectors.length > 0) {
		sectors.push(...positions.filter((_, i) => items[i].isCash));
		sectors.sort((a, b) => b.weight - a.weight);
	}
	return {
		totalValue: money(summary.totalValue, currency, locale),
		currency,
		gain:
			summary.totalCost > 0
				? { fraction: summary.unrealizedPnl / summary.totalCost, amount: summary.unrealizedPnl }
				: null,
		positionCount: holdings.length,
		positions,
		// With three positions or fewer the sum is always near 100% and says nothing.
		topThree:
			holdings.length > 3 && topThree >= TOP_THREE_LIMIT ? percentPoints(topThree, locale) : '',
		sectors
	};
}

/** The API files a holding it knows nothing about under "Unknown": missing data, not a sector. */
const isKnown = (sector: string) => sector !== 'Unknown';

async function loadPortfolioListSummaries(
	event: RequestEvent,
	lists: S['PortfolioListResponse'][]
): Promise<PortfolioListRowVM[]> {
	const out = await Promise.all(
		lists.map(async (list): Promise<PortfolioListRowVM> => {
			const query = { portfolioListId: list.id };
			const [summary, stocks] = await Promise.all([
				tryJSON<S['PortfolioSummaryResponse']>(event, 'GET', '/v1/portfolio/summary', undefined, {
					query
				}),
				tryJSON<S['StockListItem'][]>(event, 'GET', '/v1/stocks', undefined, { query })
			]);
			const id = uuidLower(list.id);
			return {
				id,
				name: list.name,
				isDefault: list.isDefault,
				canDelete: !list.isDefault,
				positionCount: `${stocks.data?.length ?? 0} positions`,
				totalValue: summary.data
					? money(summary.data.totalValue, summary.data.baseCurrency, event.locals.locale)
					: '',
				holdingsURL: '/portfolio?list=' + id
			};
		})
	);
	return out.sort((a, b) => {
		if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
		const x = a.name.toLowerCase();
		const y = b.name.toLowerCase();
		return x < y ? -1 : x > y ? 1 : 0;
	});
}

export const isUUID = (v: string) =>
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim());
