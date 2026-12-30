import { civilDateLabel } from '#lib/as-of.js';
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
			return t('Intraday');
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

/** The three parts of a source line; `cadence` is null when it is not one we know. */
export function sourceParts(
	meta: DataMeta,
	t: T,
	locale: AppLocale
): { source: string; date: string; cadence: string | null } {
	const date = civilDateLabel(meta.asOf, locale);
	return {
		source: meta.source,
		date: meta.cadence === 'quarterly' ? t('Quarter to %@', date) : t('As of %@', date),
		cadence: cadenceLabel(meta.cadence, t)
	};
}
