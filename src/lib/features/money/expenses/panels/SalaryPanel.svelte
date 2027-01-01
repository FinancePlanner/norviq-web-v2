<script lang="ts">
	// expenses.SalaryPanel (modals.templ). Posts to /expenses/salary.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import Field from '#lib/components/norviq/Field.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import { panelEnhance } from '../panel.js';
	import type { SalaryFormVM } from '../vm.js';
	import PanelHeader from './PanelHeader.svelte';
	import CancelButton from './CancelButton.svelte';

	/** `backURL`: where Cancel goes when the form is a page of its own, not in the dialog. */
	let { vm: initial, backURL }: { vm: SalaryFormVM; backURL?: string } = $props();
	let vm = $state(untrack(() => initial));
	// A save that got no answer. Not part of `vm`: a new one rebuilds the form and
	// would lose what was typed and chosen.
	let sendError = $state('');
	// The choice, until the server answers with another form.
	let currency = $derived(vm.currency);
</script>

<div id="expense-action-panel" class="vigil-modal-body">
	<PanelHeader title={t('Salary & pillar targets')} {backURL} />
	{#if sendError || vm.error}
		<p class="mt-4 text-sm text-danger" role="alert">{tLabel(sendError || vm.error)}</p>
	{/if}
	{#key vm}
		<form
			class="portfolio-form mt-6 space-y-6"
			method="POST"
			action="/expenses/salary"
			use:enhance={panelEnhance<SalaryFormVM>(
				(next) => {
					sendError = '';
					vm = next;
				},
				(_, msg) => (sendError = msg || t('Could not save salary and targets.'))
			)}
		>
			<input type="hidden" name="month" value={vm.monthQuery} />
			{#if vm.snapshotID}
				<input type="hidden" name="snapshot_id" value={vm.snapshotID} />
			{/if}
			{#if vm.storedSalary !== null}
				<input type="hidden" name="salary_stored" value={vm.storedSalary} />
			{/if}
			<Field
				id="net-salary"
				name="net_salary"
				label={t('Monthly net salary')}
				type="number"
				value={vm.salary}
				required
				wrapperClass="space-y-2"
				min="0"
				step="0.01"
			/>
			{#if vm.currencies.length}
				<div>
					<input type="hidden" name="currency_stored" value={vm.storedCurrency} />
					<SelectField
						id="budget-currency"
						name="currency"
						label={t('Currency')}
						options={vm.currencies}
						bind:value={currency}
						wrapperClass="space-y-2"
						aria-describedby="budget-currency-note"
					/>
					<!-- Always there, so that the sentence is announced when it appears. -->
					<p
						id="budget-currency-note"
						role="status"
						class={['text-sm text-muted-foreground', currency !== vm.storedCurrency && 'mt-2']}
					>
						{#if currency !== vm.storedCurrency}
							{t(
								'Amounts stay as they are and are not converted. This also applies to this month’s expenses.'
							)}
						{/if}
					</p>
				</div>
			{/if}
			<section class="space-y-4">
				<p class="field-label">{t('Pillar split (%)')}</p>
				{#each vm.shares as share (share.key)}
					<div class="budget-pillar-field border-t border-border pt-4">
						<p class="font-semibold">{tLabel(share.label)}</p>
						<p class="text-xs text-muted-foreground">{tLabel(share.hint)}</p>
						{#if share.stored !== null}
							<input type="hidden" name={'stored_share_' + share.key} value={share.stored} />
						{/if}
						<Field
							name={'share_' + share.key}
							type="number"
							value={share.value}
							class="mt-3"
							min="0"
							max="100"
							step="any"
							aria-label={t('%@ share percent', share.label)}
						/>
					</div>
				{/each}
			</section>
			<div class="portfolio-form-actions">
				<CancelButton {backURL} />
				<SubmitButton class="portfolio-form-save">{t('Save budget')}</SubmitButton>
			</div>
		</form>
	{/key}
</div>
