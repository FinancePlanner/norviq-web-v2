// The currency spend is planned in: a month's budget snapshot
// (GET /v1/budget/snapshots?year&month → currencyCode), the same source the
// expenses planner and iOS (BudgetDriftDashboard.currencyCode) use. Expenses
// carry no currency of their own, so spend, recent spend and budget figures
// print in it, and fall back to the account's portfolio currency when the
// month has no budget. null when unknown; never a default "$".

import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { getJSON } from './fetch.server.js';

type BudgetSnapshot = components['schemas']['BudgetSnapshotResponse'];

/** A month's budget currency: null without a budget, undefined when the lookup failed. */
export async function lookUpBudgetCurrency(
	event: RequestEvent,
	{ year, month }: { year: number; month: number }
): Promise<string | null | undefined> {
	const res = await getJSON<BudgetSnapshot[]>(event, '/v1/budget/snapshots', { year, month });
	if (res.status !== 200) return undefined;
	return res.data?.[0]?.currencyCode?.trim().toUpperCase() || null;
}

/** This month's budget currency; null without a budget, or when the lookup failed. */
export async function loadBudgetCurrency(
	event: RequestEvent,
	now = new Date()
): Promise<string | null> {
	const month = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
	return (await lookUpBudgetCurrency(event, month)) ?? null;
}
