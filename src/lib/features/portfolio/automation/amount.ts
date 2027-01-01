// Money and dates as the automation pages write them. A missing value is a dash,
// never a made-up zero.
import { civilDateLabel } from '#lib/as-of.js';
import { intlLocale, money, type AppLocale } from '#lib/money.js';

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

// A date alone, or a time with no offset, names no instant: it stays a day.
const INSTANT = /T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/;

/**
 * The day and time of a backend timestamp on the clock of `timeZone`, which the
 * load takes from the reader's cookie so server and browser write the same. UTC,
 * also the fallback for an unknown zone, is named.
 */
export function moment(
	raw: string | null | undefined,
	locale: AppLocale,
	timeZone: string
): string {
	const at = new Date(raw ?? '');
	if (!raw || !INSTANT.test(raw) || Number.isNaN(at.getTime())) return day(raw, locale);
	// en-CA writes "2026-10-29", which day() reads back as that same day.
	const date = new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);
	const time = new Intl.DateTimeFormat(intlLocale(locale), {
		timeStyle: 'short',
		timeZone
	}).format(at);
	// Runtimes differ in which space they put before AM and PM.
	return `${day(date, locale)}, ${time.replace(/\s/g, '\u00a0')}${timeZone === 'UTC' ? ' UTC' : ''}`;
}
