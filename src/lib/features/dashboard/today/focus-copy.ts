// Copy and links for Today's focus items (the "Focus rules" table of the P4 plan).
// The rules and keys live in focus.ts; this is only the words.

import { stepPath, stepTitle } from '#lib/features/auth-onboarding/guided-start/guide.js';
import type { T } from '#lib/i18n/index.js';
import { intlLocale, money, percentPoints, type AppLocale } from '#lib/money.js';
import type { FocusItem } from './focus.js';

const appLocale = (locale: string): AppLocale => (locale === 'pt-PT' ? 'pt-PT' : 'en');

/** "2026-11" in the user's locale: "November", "novembro". */
export function monthName(month: string, locale: string): string {
	const [y, m] = month.split('-').map(Number);
	return new Intl.DateTimeFormat(intlLocale(appLocale(locale)), {
		month: 'long',
		timeZone: 'UTC'
	}).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** currency is the budget currency; a missing one prints " —" through money(). */
export function focusText(
	item: FocusItem,
	t: T,
	locale: string,
	currency: string | null
): { text: string; href: string } {
	const loc = appLocale(locale);
	switch (item.kind) {
		case 'budget': {
			const p = item.params;
			const month = monthName(p.month, locale);
			if (p.state === 'over') {
				return {
					text: t('%s budget: %s over', month, money(p.spent - p.planned, currency, loc)),
					href: '/expenses'
				};
			}
			const left = money(p.remaining, currency, loc);
			return {
				text:
					p.daysLeft === 1
						? t('%s budget: %s left · 1 day', month, left)
						: t('%s budget: %s left · %d days', month, left, p.daysLeft),
				href: '/expenses'
			};
		}
		case 'goals':
			return {
				text:
					item.params.count === 1
						? t('%s is behind plan', item.params.title)
						: t('%d goals behind plan', item.params.count),
				href: '/goals'
			};
		case 'rebalance':
			return {
				text: t(
					'Rebalance %s: %s off target',
					item.params.scopeName,
					percentPoints(Math.abs(item.params.driftBasisPoints) / 100, loc)
				),
				href: '/portfolio/rebalancing'
			};
		case 'earnings': {
			const symbols = item.params.symbols.join(', ');
			return {
				text:
					item.params.symbols.length === 1
						? t('Earnings this week: %s', symbols)
						: t('Review %d upcoming earnings: %s', item.params.symbols.length, symbols),
				href: '/portfolio/earnings'
			};
		}
		case 'setup':
			return { text: t(stepTitle(item.params.step)), href: stepPath(item.params.step) };
	}
}
