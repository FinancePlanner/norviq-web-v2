import type { Locale } from '#lib/i18n/index.js';

// The budget currency list of the salary form. Built on the server only, so the
// page renders the same names on both sides.

const COMMON = ['EUR', 'USD', 'GBP', 'BRL'];
// For a runtime that cannot list currencies.
const FALLBACK =
	'AED ARS AUD BRL CAD CHF CLP CNY COP CZK DKK EUR GBP HKD HUF IDR ILS INR JPY KRW MXN MYR NOK NZD PEN PHP PLN RON SAR SEK SGD THB TRY TWD USD VND ZAR';

export const isCurrencyCode = (code: string) => /^[A-Z]{3}$/.test(code);

/** `first` (the stored currency), EUR, USD, GBP and BRL, then the rest by name. */
export function currencyOptions(
	locale: Locale,
	...first: string[]
): { value: string; label: string }[] {
	const names = new Intl.DisplayNames([locale], { type: 'currency' });
	const option = (code: string) => {
		// of() throws for what is not a code, and answers an unknown code with itself.
		const name = isCurrencyCode(code) ? names.of(code) : undefined;
		return { value: code, label: name && name !== code ? `${name} (${code})` : code };
	};
	const top = new Set([...first.filter(Boolean), ...COMMON]);
	const all =
		typeof Intl.supportedValuesOf === 'function'
			? Intl.supportedValuesOf('currency')
			: FALLBACK.split(' ');
	const rest = all
		.filter((code) => !top.has(code))
		.map(option)
		.sort((a, b) => a.label.localeCompare(b.label, locale));
	return [...[...top].map(option), ...rest];
}
