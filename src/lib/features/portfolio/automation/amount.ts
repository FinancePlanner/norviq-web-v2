// Money and dates as the automation pages write them. A missing value is a dash,
// never a made-up zero.
import { civilDateLabel } from '#lib/as-of.js';
import { money, type AppLocale } from '#lib/money.js';

const MISSING = '\u2014';

export const amount = (
	value: number | null | undefined,
	currency: string | null | undefined,
	locale: AppLocale
): string =>
	value === null || value === undefined || !Number.isFinite(value)
		? MISSING
		: money(value, currency, locale);

/** The calendar day of a backend date or timestamp, the same in every time zone. */
export const day = (raw: string | null | undefined, locale: AppLocale): string =>
	raw ? civilDateLabel(raw, locale) : MISSING;
