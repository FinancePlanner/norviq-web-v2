// The rows of the stock page's Key figures card. Pure.

import { translateLabel, type T } from '#lib/i18n/index.js';
import type { AppLocale } from '#lib/money.js';
import type { DetailViewModel } from './detail.js';

export interface FigureRow {
	label: string;
	value: string;
	tone?: 'up' | 'down' | 'flat';
	/** Part of Pro: the row names the figures and `value` is empty. */
	locked?: boolean;
}

const DASH = '—';

const TONES: Record<string, FigureRow['tone']> = {
	positive: 'up',
	negative: 'down',
	neutral: 'flat'
};

/** The ratios Pro always has a row for, with a dash when the answer lacks them. */
const LEADING = ['P/E ratio', 'Net margin'];

/** Shown in the page's header, not here. */
const IN_HEADER = new Set(['52W high', '52W low']);

function change(label: string, value: string, changeClass: string): FigureRow {
	const tone = TONES[changeClass];
	return { label, value: value || DASH, ...(tone && { tone }) };
}

/**
 * Market cap and returns for everyone; the ratios for Pro, one locked row
 * otherwise. While the plan is unknown nothing is locked, and the ratios are
 * there when the API gave them.
 */
export function keyFigures(
	vm: DetailViewModel,
	isPro: boolean,
	locale: AppLocale,
	t: T
): FigureRow[] {
	const marketCap: FigureRow = { label: t('Market cap'), value: vm.marketCap || DASH };
	const returns: FigureRow[] = [
		change(t('3 months'), vm.return3M, vm.return3MClass),
		change(t('6 months'), vm.return6M, vm.return6MClass),
		change(t('This year'), vm.returnYTD, vm.returnYTDClass),
		change(t('1 year'), vm.return1Y, vm.return1YClass)
	];
	if (!isPro && !vm.billingUnknown)
		return [marketCap, ...returns, { label: t('P/E and margin'), value: '', locked: true }];
	if (!isPro && !vm.basicFinancials.hasData) return [marketCap, ...returns];

	const metrics = vm.basicFinancials.metrics.filter((m) => !IN_HEADER.has(m.label));
	const row = ({ label, value }: FigureRow) => ({ label: translateLabel(locale, label), value });
	return [
		marketCap,
		...LEADING.map((label) =>
			row(metrics.find((m) => m.label === label) ?? { label, value: DASH })
		),
		...returns,
		...metrics.filter((m) => !LEADING.includes(m.label)).map(row)
	];
}
