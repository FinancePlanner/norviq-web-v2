import type { RequestEvent } from '@sveltejs/kit';
import { planCurrencies } from '#lib/features/dashboard/goals/plan.server.js';
import { apiJSON } from '#lib/server/api.js';
import { CALL_TIMEOUT_MS, patchOnboardingProgress } from './onboarding.server.js';

interface Profile {
	userProfile?: {
		/** The choice of the user, or what the API takes from the portfolio or the browser. */
		effectiveDisplayCurrency?: string;
		displayCurrencySource?: 'user' | 'portfolio' | 'locale' | 'default';
	};
}

// The regions that the API knows, for when it cannot be asked.
const REGION_CURRENCY: Record<string, string> = {
	US: 'USD',
	GB: 'GBP',
	CA: 'CAD',
	CH: 'CHF',
	DK: 'DKK',
	SE: 'SEK',
	NO: 'NOK',
	PL: 'PLN',
	JP: 'JPY',
	AU: 'AUD'
};

function browserCurrency(language: string | null): string {
	const region = /^[a-z]+-([a-z]{2})\b/i.exec(language?.trim() ?? '')?.[1].toUpperCase();
	return REGION_CURRENCY[region ?? ''] ?? 'EUR';
}

/** The currency to fill in, and the one that was chosen before ('' without one). */
export async function startCurrency(
	event: RequestEvent
): Promise<{ currency: string; storedCurrency: string }> {
	// The language of the site has no region, the browser's has.
	const language = event.request.headers.get('accept-language');
	try {
		const { userProfile } = await apiJSON<Profile>(event, 'GET', '/v1/users', undefined, {
			headers: language ? { 'Accept-Language': language } : {},
			signal: AbortSignal.timeout(CALL_TIMEOUT_MS)
		});
		const currency = userProfile?.effectiveDisplayCurrency;
		if (currency)
			return {
				currency,
				storedCurrency: userProfile.displayCurrencySource === 'user' ? currency : ''
			};
	} catch (err) {
		console.warn('onboarding: read display currency', err);
	}
	// There may be a choice that we could not read: a guess left as it is must not replace it.
	const guess = browserCurrency(language);
	return { currency: guess, storedCurrency: guess };
}

export const isOffered = (event: RequestEvent, currency: string) =>
	planCurrencies(event).some(({ value }) => value === currency);

/** Best-effort, like the answers. */
export async function saveDisplayCurrency(event: RequestEvent, currency: string): Promise<void> {
	try {
		await patchOnboardingProgress(event, { displayCurrency: currency });
	} catch (err) {
		console.warn('onboarding: save display currency', err);
	}
}
