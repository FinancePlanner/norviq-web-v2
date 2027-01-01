<script lang="ts">
	// The dialog of a stock's own cases. It outlives the stock of the page, so a save
	// that fails late is told on the next one: each sentence names its stock.
	import { invalidateAll } from '$app/navigation';
	import { t } from '#lib/i18n/context.svelte.js';
	import { FormErrorBanner, SecondaryButton } from '#lib/components/norviq/index.js';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import { request } from '#lib/features/portfolio/holdings/client.js';
	import { Visits } from '#lib/features/portfolio/holdings/visits.svelte.js';
	import type { ValuationFormVM, ValuationResult } from '../detail.js';
	import ValuationPanel from './ValuationPanel.svelte';

	let { busy = false }: { /** Another form of the page is open. */ busy?: boolean } = $props();

	const ID = 'valuation-action-dialog';
	/** How long a request may take, in ms. */
	const LIMIT = 30_000;
	const url = (symbol: string) => `/portfolio/${symbol}/valuation/edit`;

	let open = $state(false);
	let form = $state.raw<ValuationFormVM | null>(null);
	/** The dialog then holds this instead of the form. */
	let error = $state('');
	const visits = new Visits({
		open: () => open,
		busy: () => busy,
		tell: (message) => show(message),
		reload: () => invalidateAll()
	});

	function show(message = '') {
		visits.begin();
		form = null;
		error = message;
		dialog.openDialog(ID);
	}

	/** Opens the dialog, empty until the form of this stock is here. */
	export async function load(symbol: string) {
		show();
		const left = visits.leaving();
		const result = await request<ValuationResult>(url(symbol), 'GET', undefined, LIMIT);
		if (left()) return;
		if (typeof result === 'string') error = t("Couldn't load the form. Try again.");
		else if ('panel' in result && result.panel === 'form') form = result.vm;
		else if ('panel' in result) error = result.message;
	}

	async function save(symbol: string, element: HTMLFormElement): Promise<string> {
		const left = visits.leaving();
		const result = await request<ValuationResult>(url(symbol), 'POST', element, LIMIT);
		if (visits.gone) return '';
		const saved = typeof result !== 'string' && 'redirect' in result;
		// Without an answer it may be there. The page is not loaded again for that: with no
		// connection that fails as well, and takes the page and the form with it.
		const unanswered = result === 'unanswered';
		if (left()) {
			const reason = unanswered
				? 'No answer from Norviq. The valuation of %@ may have been saved: open it to check before you try again.'
				: 'The valuation of %@ was not saved. Open it and try again.';
			visits.settle(saved ? '' : t(reason, symbol));
			return '';
		}
		if (saved) {
			visits.loading();
			void invalidateAll();
			dialog.closeDialog(ID);
			return '';
		}
		if (unanswered)
			return 'No answer from Norviq. It may have been saved: close this form and open it again to check.';
		return typeof result !== 'string' && 'message' in result
			? result.message
			: 'Could not save valuation. Check your ranges and try again.';
	}
</script>

<dialog.Dialog id={ID} bind:open>
	<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
		{#if error}
			<div class="portfolio-modal-panel glass-card p-6 md:p-8">
				<FormErrorBanner message={error} />
				<SecondaryButton class="mt-4 px-5" onclick={() => dialog.closeDialog(ID)}
					>{t('Close')}</SecondaryButton
				>
			</div>
		{:else if form}
			{@const vm = form}
			{#key vm}
				<ValuationPanel {vm} onsubmit={(element) => save(vm.symbol, element)} />
			{/key}
		{/if}
	</dialog.Content>
</dialog.Dialog>
