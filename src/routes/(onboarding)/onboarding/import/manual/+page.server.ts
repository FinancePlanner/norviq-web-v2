import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { formValue } from '#lib/form-value.js';
import {
	HOLDINGS_RESULT,
	afterImportPath,
	finishWithHoldings
} from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';
import {
	MAX_MANUAL_IMPORT_ROWS,
	bulkCreateStocks,
	defaultManualPageVM,
	manualPageVMFromQuery,
	parseBulkManualImport
} from '#lib/features/auth-onboarding/onboarding/import.server.js';
import { resume } from '#lib/server/onboarding.js';

// GET /onboarding/import/manual (onboarding.go ImportManual). Reachable after
// onboarding from Settings → Integrations; no funnel bounce.
export const load: PageServerLoad = async (event) => {
	const vm = manualPageVMFromQuery(event.url);
	vm.added = event.url.searchParams.get('added') === '1';
	return { open: (await resume(event)) !== null, vm };
};

export const actions: Actions = {
	// POST /onboarding/import/manual (ImportManualSubmit): re-renders the page
	// with the entered rows.
	default: async (event) => {
		const form = await event.request.formData().catch(() => null);
		// A part was saved from this page before, and that ended the onboarding.
		const ended = formValue(form, 'ended') ? { next: HOLDINGS_RESULT } : {};
		if (!form) return { vm: { ...defaultManualPageVM(), error: 'Invalid form submission.' } };

		const { stocks, vm, error } = parseBulkManualImport(form);
		if (error) return { vm: { ...vm, error }, ...ended };

		if (form.get('action') === 'add_row') {
			vm.rows.push({ symbol: '', shares: '', buyPrice: '' });
			if (vm.rows.length > MAX_MANUAL_IMPORT_ROWS)
				vm.rows = vm.rows.slice(0, MAX_MANUAL_IMPORT_ROWS);
			return { vm, ...ended };
		}

		const { created, refused, error: failure } = await bulkCreateStocks(event, stocks);
		if (failure) return { vm: { ...vm, error: failure }, ...ended };
		if (refused.length === 0) redirect(303, ended.next ?? (await afterImportPath(event, 'manual')));

		// Only these stay: a saved one that is sent again would be added to itself.
		const typed = vm.rows.filter(({ symbol }) => symbol);
		const symbolsBy: Record<string, string[]> = {};
		for (const { index, why } of refused) (symbolsBy[why] ??= []).push(stocks[index].symbol);
		const next = ended.next ?? (created > 0 ? await finishWithHoldings(event) : null);
		return {
			vm: { ...vm, rows: refused.map(({ index }) => typed[index]), added: created > 0 },
			refused: Object.entries(symbolsBy).map(([why, symbols]) => ({
				symbols: symbols.join(', '),
				why
			})),
			...(next ? { next } : {})
		};
	}
};
