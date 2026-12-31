import type { MonthBudget } from './expenses/types.js';

/**
 * The budget a month's expenses are saved in, '' for the current month's. null when the
 * lookup failed or took over 5 seconds. Asked for a scanned receipt, never on page load.
 */
export async function lookUpMonthBudget(month: string): Promise<MonthBudget | null> {
	try {
		const res = await fetch(`/expenses/budget-currency?month=${encodeURIComponent(month)}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(5000)
		});
		return res.ok ? await res.json<MonthBudget | null>() : null;
	} catch {
		return null;
	}
}
