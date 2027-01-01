<script lang="ts">
	// onboarding.CSVPage + CSVPreviewPanel. The form posts to ?/preview and the
	// panel's import button re-submits it to ?/commit (form + formaction), so the
	// file selected above is sent again. The form is never reset.
	import { tick } from 'svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import CSVImportFormatHint from '#lib/components/norviq/CSVImportFormatHint.svelte';
	import Field from '#lib/components/norviq/Field.svelte';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import SecondarySubmitButton from '#lib/components/norviq/SecondarySubmitButton.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import * as table from '#lib/components/norviq/tui/table/index.js';
	import { countScreens } from '#lib/features/auth-onboarding/onboarding/count-screens.svelte.js';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// Not when opened from Settings by someone who finished onboarding before.
	countScreens(() => (data.open ? 'holdings_csv' : null));

	const options = $derived(
		data.providers.map((p) => ({ value: p, label: p, selected: p === data.provider }))
	);
	const vm = $derived(form?.preview ?? null);
	const next = $derived(form && 'next' in form ? form.next : undefined);
	const Send = $derived(next ? SecondarySubmitButton : SubmitButton);
	// Symbols the commit would replace although this import did not create them.
	const conflicts = $derived(
		vm ? vm.rows.filter((r) => r.foreignHolding).map((r) => r.symbol) : []
	);
	// After a 409 re-preview no row is flagged foreign (the backend also flags
	// rows this import account does not own), so fall back to the rows that
	// replace an existing holding and keep the toggle whenever a confirm is due.
	const replaceSymbols = $derived(
		conflicts.length > 0
			? conflicts
			: vm
				? vm.rows.filter((r) => r.replacesExisting).map((r) => r.symbol)
				: []
	);
	const replaceCopy = $derived(
		t(
			'Replace positions you already hold in %@. Without this, the import stops rather than leaving two rows for the same symbol.',
			replaceSymbols.join(', ')
		)
	);
	const showMergeToggle = $derived(conflicts.length > 0 || (vm?.needsMergeConfirm ?? false));
	const importSummary = (inserted: number, updated: number) =>
		inserted === 0 && updated === 0
			? t('No positions were changed.')
			: t('Added or updated your portfolio.');
	let panel = $state<HTMLElement>();
	const submit = withSpinner(({ action }) => async ({ update }) => {
		await update({ reset: false });
		await tick();
		// The import button goes once its answer is there, and the focus with it.
		if (action.search === '?/commit' && document.activeElement === document.body) panel?.focus();
	});
</script>

<svelte:head><title>{t('CSV import')} - Norviq</title></svelte:head>

<StepFrame
	title={t('CSV import')}
	lead={t("Upload a broker export. We'll preview rows before importing.")}
	part={data.open || next ? 3 : undefined}
	back={next ? undefined : data.open ? '/onboarding/import' : '/settings/integrations'}
>
	<CSVImportFormatHint />
	<form
		id="csv-form"
		method="POST"
		action="?/preview"
		class="onboarding-step-card glass-card p-6 md:p-8"
		enctype="multipart/form-data"
		use:enhance={submit}
	>
		<input type="hidden" name="portfolio_list_id" value={data.portfolioListId} />
		{#if next}<input type="hidden" name="ended" value="1" />{/if}
		<SelectField
			id="provider"
			name="provider"
			label={t('Broker format')}
			required
			wrapperClass="space-y-2"
			{options}
		/>
		<Field
			id="file"
			name="file"
			label={t('CSV file')}
			type="file"
			required
			class="mt-2"
			wrapperClass="mt-6"
			accept=".csv,text/csv"
		/>
		<Send class="mt-6 min-h-11 w-auto px-6">{t('Preview import')}</Send>
	</form>
	<div id="csv-preview">
		{#if vm}
			<div class="csv-preview onboarding-step-card glass-card p-6" tabindex="-1" bind:this={panel}>
				{#if vm.error}
					<FormErrorBanner message={tLabel(vm.error)} />
				{/if}
				{#if vm.committed}
					<p class="font-semibold text-[var(--color-success)]">{t('Import complete')}</p>
					<p class="mt-2 text-sm text-muted-foreground">
						{tLabel(importSummary(vm.inserted, vm.updated))}
					</p>
					{#if vm.errors.length > 0}
						<p class="mt-4 text-sm font-semibold text-[var(--color-warning)]">
							{t('Some rows were skipped:')}
						</p>
						<ul class="mt-1 space-y-1 text-sm text-[var(--color-warning)]">
							{#each vm.errors as msg, i (i)}
								<li>{tLabel(msg)}</li>
							{/each}
						</ul>
					{/if}
				{:else if !vm.error || vm.rows.length > 0}
					{#if vm.errors.length > 0}
						<ul class="mt-2 space-y-1 text-sm text-[var(--color-warning)]">
							{#each vm.errors as msg, i (i)}
								<li>{tLabel(msg)}</li>
							{/each}
						</ul>
					{/if}
					{#if vm.rows.length === 0}
						<p class="text-sm text-muted-foreground">{t('No rows found in this file.')}</p>
					{:else}
						<div class="csv-preview-table-wrap mt-4 overflow-x-auto">
							<table.Table class="csv-preview-table w-full text-sm">
								<thead>
									<tr>
										<th class="text-left text-muted-foreground">{t('Line')}</th>
										<th class="text-left">{t('Symbol')}</th>
										<th class="text-right">{t('Shares')}</th>
										<th class="text-right">{t('Price')}</th>
									</tr>
								</thead>
								<tbody>
									{#each vm.rows as row, i (i)}
										<tr>
											<td class="opacity-50">{row.line}</td>
											<td class="font-semibold">
												{row.symbol}
												{#if row.replacesExisting}
													<span class="block text-xs font-normal text-muted-foreground"
														>{t('Replaces your existing %@', row.symbol)}</span
													>
												{/if}
											</td>
											<td class="text-right">{row.shares}</td>
											<td class="text-right">{row.buyPrice}</td>
										</tr>
									{/each}
								</tbody>
							</table.Table>
						</div>
						{#if showMergeToggle}
							<label
								class="mt-4 flex items-start gap-2 rounded border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/5 p-3 text-sm"
							>
								<input
									type="checkbox"
									name="confirm_merge_existing"
									value="1"
									form="csv-form"
									class="mt-0.5"
									checked={vm.needsMergeConfirm}
								/>
								<span>{tLabel(replaceCopy)}</span>
							</label>
						{/if}
						<div class="mt-6 flex flex-wrap items-center gap-3">
							<!-- form + formaction retarget this button at the commit action. -->
							<Send class="min-h-11 w-auto px-6" form="csv-form" formaction="?/commit"
								>{t('Import %@ positions', vm.rows.length)}</Send
							>
							<span class="text-xs text-muted-foreground">{t('Uses the file selected above')}</span>
						</div>
					{/if}
				{/if}
				{#if next}
					<PrimaryButton href={next} class="mt-6 min-h-12 px-6">{t('Continue')}</PrimaryButton>
				{/if}
			</div>
		{/if}
	</div>
</StepFrame>

<style>
	.csv-preview:focus {
		outline: none;
	}
</style>
