/**
 * The shell's overlays, each in its own chunk. The shell loads this module on
 * the first opening instead of importing them itself: an import() carries the
 * file names of everything its target needs, and every signed-in page would pay
 * for those lists.
 */
export const loadCommandPalette = () => import('./command-palette/CommandPalette.svelte');
export const loadQuickCard = () =>
	import('#lib/features/dashboard/assistant/components/QuickCard.svelte');
export const loadQuickExpense = () =>
	import('#lib/features/money/expenses/QuickExpenseModal.svelte');
