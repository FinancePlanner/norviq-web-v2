import { locale } from '#lib/i18n/context.svelte.js';
import type { ReceiptDraft } from './expenses/types.js';

/**
 * A receipt's items as the expense's notes, one line each: "2 × Milk 1.98". The
 * quantity is left out when it is missing or 1. iOS writes the same lines.
 */
export function receiptNotes(draft: ReceiptDraft): string {
	const money = new Intl.NumberFormat(locale(), {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
		useGrouping: false
	});
	return (draft.lineItems ?? [])
		.map(({ description, amount, quantity }) => {
			const count = quantity == null || quantity === 1 ? '' : `${quantity} × `;
			return `${count}${description.trim()} ${money.format(amount)}`;
		})
		.join('\n');
}
