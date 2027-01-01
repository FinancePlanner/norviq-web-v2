import { error, type RequestEvent } from '@sveltejs/kit';
import { isFeatureAvailable, isPro } from '../billing.js';
import { loadBillingContext } from './app-context.js';

// middleware.RequireFeature / RequirePro. Throws a 402 that (app)/+error.svelte
// renders as the Pro gate page, inside the app shell.
export async function requireFeature(event: RequestEvent, featureKey: string, featureName: string) {
	const billing = await loadBillingContext(event);
	const ok = featureKey ? isFeatureAvailable(billing, featureKey) : isPro(billing);
	if (!ok) error(402, featureName || 'Norviq Pro', { proGate: featureName || 'Norviq Pro' });
}

/** As `requireFeature`, but an account whose plan is not known passes: the API decides. */
export async function refuseWithoutFeature(
	event: RequestEvent,
	featureKey: string,
	featureName: string
) {
	const billing = await loadBillingContext(event);
	if (billing && !isFeatureAvailable(billing, featureKey))
		error(402, featureName, { proGate: featureName });
}

export const requirePro = (event: RequestEvent, featureName: string) =>
	requireFeature(event, '', featureName);
