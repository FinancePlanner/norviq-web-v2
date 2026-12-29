import { expect, test } from 'vitest';
import type { BillingContext } from '#lib/billing.js';
import { emptySubscriptionVM, hydrateSubscriptionVM } from './subscription.js';

// The backend still lists `broker_sync`, so the catalogue is what keeps it off the page.
test('the subscription page does not list the retired broker sync', () => {
	const vm = emptySubscriptionVM();
	hydrateSubscriptionVM(vm, {
		plan: 'free',
		features: [
			{ key: 'broker_sync', title: 'Broker sync', requiredPlan: 'pro', available: true },
			{ key: 'crypto', title: 'Crypto', requiredPlan: 'pro', available: true }
		]
	} as unknown as BillingContext);
	const titles = vm.featureGroups.flatMap((g) => g.rows.map((r) => r.title));
	expect(titles).toEqual(['Crypto', 'Q requests']);
});

// The numbers are FreeLimits and the goal and AI limits in norviq-backend-v2
// (internal/platform/entitlements/features.go, goalplanning, AI_FREE_MONTHLY_LIMIT).
test('the comparison states what the free plan stops at', () => {
	const vm = emptySubscriptionVM();
	const free = ['portfolio_lists', 'holdings', 'watchlist_items', 'csv_imports', 'goal_planning'];
	hydrateSubscriptionVM(vm, {
		plan: 'free',
		features: [
			...free.map((key) => ({ key, title: key, available: true })),
			{ key: 'expense_planner', title: 'x', available: true },
			{ key: 'crypto', title: 'x', requiredPlan: 'pro', available: false },
			{ key: 'ai_insights', title: 'x', requiredPlan: 'pro', available: false }
		]
	} as unknown as BillingContext);
	expect(vm.featureGroups.flatMap((g) => g.rows.map((r) => [r.title, r.free, r.pro]))).toEqual([
		['Portfolios', '1', '25'],
		['Holdings', '5', 'Unlimited'],
		['Watchlist items', '10', 'Unlimited'],
		['Portfolio and watchlist CSV imports', '1 a month', 'Unlimited'],
		['Active financial goals', '1', 'Unlimited'],
		['Crypto', '—', 'Yes'],
		['Core budgets and expenses', 'Yes', 'Yes'],
		['Q requests', '5 a month', 'Unlimited'],
		['AI insights', '—', 'Yes']
	]);
});

test('a limit is not shown as free when the backend says the feature is Pro', () => {
	const vm = emptySubscriptionVM();
	hydrateSubscriptionVM(vm, {
		plan: 'free',
		features: [{ key: 'csv_imports', title: 'x', requiredPlan: 'pro', available: false }]
	} as unknown as BillingContext);
	expect(vm.featureGroups[0].rows[0].free).toBe('—');
});
