// Today's Recent activity: rows grouped by day (headers "Today", "Yesterday",
// else the date) and labelled with the domain the event belongs to. Pure.
// Days are UTC calendar days, the same convention as the rest of the Today
// loader (`today` is `isoDate(now)`) and the mapper's timestamps.

import type { T } from '#lib/i18n/index.js';
import type { AppLocale } from '#lib/money.js';
import { parseTime } from '../shared.js';
import type { ActivityItemVM } from '../types.js';
import type { UserActivity } from '../activity/mappers.js';
import type { ActivityGroupVM } from './types.js';

/** The domain an activity belongs to, as its translated label. */
export function activityDomainLabel(type: UserActivity['type'], t: T): string {
	switch (type) {
		case 'expense_recorded':
		case 'expense_updated':
			return t('Spending');
		case 'stock_added':
		case 'stock_updated':
			return t('Investments');
		default:
			return t('Other');
	}
}

const DAY_MS = 86_400_000;

function dayHeader(day: string, today: string, t: T, locale: AppLocale): string {
	if (day === today) return t('Today');
	const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
	if (day === yesterday) return t('Yesterday');
	return new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(`${day}T00:00:00Z`));
}

/**
 * `raw` and `rows` are the same list (mapActivities returns one row per item,
 * in order). Groups keep the feed's order; an event with no usable time goes
 * under the previous group, or its own header-less one when first.
 */
export function groupActivity(
	raw: readonly UserActivity[],
	rows: readonly ActivityItemVM[],
	today: string,
	t: T,
	locale: AppLocale
): ActivityGroupVM[] {
	const groups: ActivityGroupVM[] = [];
	raw.forEach((a, i) => {
		const created = parseTime(a.createdAt);
		const day = created ? created.toISOString().slice(0, 10) : '';
		const row = { ...rows[i], domainLabel: activityDomainLabel(a.type, t) };
		const last = groups[groups.length - 1];
		if (last && (day === last.day || day === '')) {
			last.rows.push(row);
			return;
		}
		groups.push({ day, label: day ? dayHeader(day, today, t, locale) : '', rows: [row] });
	});
	return groups;
}
