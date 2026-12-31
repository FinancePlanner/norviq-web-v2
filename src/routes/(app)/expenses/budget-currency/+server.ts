import { error, isHttpError, type RequestHandler } from '@sveltejs/kit';
import { apiJSON } from '#lib/server/api.js';
import { monthQueryString, parseExpensesMonth } from '#lib/features/money/expenses/month.js';
import { getMonthBudget, getSpendSnapshot } from '#lib/features/money/expenses/planner.server.js';

// GET /expenses/budget-currency?month=2026-12: the currency of that month's expenses
// (MonthBudget), null when it could not be looked up. Record spend and Quick Add ask when
// a receipt has been scanned, for the month its expense will be saved in.
export const GET: RequestHandler = async (event) => {
	const raw = event.url.searchParams.get('month');
	const month = parseExpensesMonth(raw);
	// Not another month's currency: parseExpensesMonth takes this month for one it cannot read.
	if (raw !== monthQueryString(month)) error(400, 'invalid month');
	// Asked again after a Yes has changed it.
	const headers = { 'Cache-Control': 'private, no-store' };
	return Response.json(await getMonthBudget(event, month), { headers });
};

// POST /expenses/budget-currency { month, currency }: a member whose receipt is in
// another currency said that the month's budget is in it too (BudgetCurrencyQuestion).
// A month without one gets the latest budget's currency, so then that one is changed.
//
// Only for a budget in USD, which is what the backend stores when a client sent
// no currency. Amounts are not converted. The backend's PATCH needs salary and
// month, and empties shares it is not sent, so they are read here and sent back
// as they were; the browser never sends them.
export const POST: RequestHandler = async (event) => {
	const body = (await event.request.json().catch(() => null)) as {
		month?: unknown;
		currency?: unknown;
	} | null;
	const { month: rawMonth, currency: currencyCode } = body ?? {};
	const month = parseExpensesMonth(typeof rawMonth === 'string' ? rawMonth : '');
	// parseExpensesMonth takes this month for one it cannot read.
	if (rawMonth !== monthQueryString(month)) error(400, 'invalid month');
	if (typeof currencyCode !== 'string' || !/^[A-Z]{3}$/.test(currencyCode))
		error(400, 'invalid currency');

	try {
		const snapshot = await getSpendSnapshot(event, month);
		const current = snapshot?.currencyCode?.trim().toUpperCase();
		// Saved before, but the answer never reached the browser, so it was sent again.
		if (current === currencyCode) return new Response(null, { status: 204 });
		if (!snapshot || current !== 'USD') error(409, 'the budget is not in USD');
		const { id, monthStart, netSalary, targetShares } = snapshot;
		if (!monthStart || typeof netSalary !== 'number' || !targetShares)
			error(502, 'incomplete budget');
		await apiJSON(event, 'PATCH', `/v1/budget/snapshots/${id}`, {
			monthStart,
			netSalary,
			targetShares,
			currencyCode
		});
	} catch (err) {
		if (isHttpError(err)) throw err;
		console.error('change budget currency', err);
		error(502, 'failed to change the budget currency');
	}
	return new Response(null, { status: 204 });
};
