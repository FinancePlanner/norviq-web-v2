// Port of loadStockAnalysisTab (norviq-web internal/handlers/stock_detail_analysis_data.go).
//
// Four requests run side by side, each best-effort: one that is refused, fails, has
// a date that is none, or an empty list leaves its sections out. The page has the
// ratios and the analysts' ratings already.
import type { RequestEvent } from '@sveltejs/kit';
import { ask, troubleIn } from '../ask.server.js';
import {
	buildAnalysisTabVM,
	type AnalystEstimatesResponse,
	type FinancialGrowthResponse,
	type PageFigures,
	type RatiosTTMResponse,
	type StockAnalysisMetricsResponse
} from './mappers.js';
import type { AnalysisTabVM } from './types.js';

/** openapi_types.Date.UnmarshalJSON: time.Parse("2006-01-02"). */
function isGoDate(s: unknown): boolean {
	if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
	const [y, m, d] = s.split('-').map(Number);
	const t = new Date(Date.UTC(y, m - 1, d));
	return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

const nonEmpty = <T>(rows: T[] | null): T[] | null =>
	Array.isArray(rows) && rows.length > 0 ? rows : null;

/** The rows of a list; none of them when one has a date that is none. */
const dated = <T extends { date: string }>(rows: T[] | null): T[] | null => {
	const all = nonEmpty(rows);
	return all?.every((row) => isGoDate(row.date)) ? all : null;
};

export async function loadAnalysisTab(
	event: RequestEvent,
	symbol: string,
	page: Promise<PageFigures>
): Promise<AnalysisTabVM> {
	const s = encodeURIComponent(symbol);
	const [analysis, ratios, growth, estimates, figures] = await Promise.all([
		ask<StockAnalysisMetricsResponse>(event, `/v1/market/analysis/${s}`),
		ask<RatiosTTMResponse[]>(event, `/v1/market/ratios-ttm/${s}`),
		ask<FinancialGrowthResponse[]>(event, `/v1/market/financial-growth/${s}`, {
			limit: 8,
			period: 'annual'
		}),
		ask<AnalystEstimatesResponse[]>(event, `/v1/market/analyst-estimates/${s}`, {
			limit: 6,
			period: 'annual'
		}),
		page
	]);
	const tab = buildAnalysisTabVM(
		analysis.body,
		nonEmpty(ratios.body)?.[0] ?? null,
		dated(growth.body),
		dated(estimates.body),
		figures
	);
	return { ...tab, trouble: troubleIn(analysis, ratios, growth, estimates) };
}
