import { civilDateLabel } from '#lib/as-of.js';
import type { AppLocale } from '#lib/money.js';

const ISO = /(\d{4}-\d{2}-\d{2})(?:T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?)?/g;

/**
 * Every ISO date in the text as "4 Mar 2026". The day, the time and the zone
 * are the ones written, never converted to the reader's own.
 */
export const readableDates = (text: string, locale: AppLocale) =>
	text.replace(ISO, (_, day: string, time?: string, zone?: string) => {
		const date = civilDateLabel(day, locale);
		if (!time) return date;
		return `${date}, ${time}${zone ? ' ' + (zone === 'Z' ? 'UTC' : zone) : ''}`;
	});
