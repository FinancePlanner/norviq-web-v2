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
	expect(titles).toEqual(['Crypto']);
});
