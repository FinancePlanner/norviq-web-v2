import { civil, civilDateLabel } from '#lib/as-of.js';
import type { T } from '#lib/i18n/index.js';
import type { AppLocale } from '#lib/money.js';

/** Where a section's data comes from and how old it is, as the API sends it. */
export interface DataMeta {
	source: string;
	sourceUrl?: string;
	asOf: string;
	updatedAt: string;
	/** Not a union: the API may add cadences that this build does not know. */
	cadence: string;
	stale: boolean;
	notice?: string;
}

// Each label is a literal t() call, so the pt-PT catalogue test finds it.
function cadenceLabel(cadence: string, t: T): string | null {
	switch (cadence) {
		case 'intraday':
			return t('May be delayed');
		case 'daily':
			return t('Daily');
		case 'twice-monthly':
			return t('Twice a month');
		case 'monthly':
			return t('Monthly');
		case 'quarterly':
			return t('Quarterly');
		case 'static':
			return t('Fixed');
		default:
			return null;
	}
}

// False for an empty, missing or unreadable value, and for a day such as 30 February.
function isCivilDate(raw: string): boolean {
	if (!raw) return false;
	const { y, m, d } = civil(raw);
	const day = new Date(Date.UTC(y, m - 1, d));
	return day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
}

/**
 * The parts of a source line, in reading order. A null part is left out: `date`
 * when asOf is not a date, `staleNote` when the data is fresh, `cadence` when it
 * is not one we know.
 */
export function sourceParts(
	meta: DataMeta,
	t: T,
	locale: AppLocale
): { source: string; date: string | null; staleNote: string | null; cadence: string | null } {
	let date: string | null = null;
	if (isCivilDate(meta.asOf)) {
		const day = civilDateLabel(meta.asOf, locale);
		date = meta.cadence === 'quarterly' ? t('Quarter to %@', day) : t('As of %@', day);
	}
	return {
		source: meta.source,
		date,
		// In words, because the warning colour alone does not reach every reader.
		staleNote: meta.stale ? t('Out of date') : null,
		cadence: cadenceLabel(meta.cadence, t)
	};
}
