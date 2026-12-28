<script lang="ts">
	// Edits a saved expense. Posts to /expenses/{id}/edit, which sends back what
	// this form does not show (receipt details, foreign currency, plan item).
	import { untrack } from 'svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import Field from '#lib/components/norviq/Field.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import TextareaField from '#lib/components/norviq/TextareaField.svelte';
	import { resolvePillarKey, resolvePillars } from '../../pillars.js';
	import { panelEnhance } from '../panel.js';
	import { categoryOptions, splitModeOptions, type EditExpenseFormVM } from '../vm.js';
	import PanelHeader from './PanelHeader.svelte';
	import CancelButton from './CancelButton.svelte';

	/** `backURL`: where Cancel goes when the form is a page of its own, not in the dialog. */
	let { vm: initial, backURL }: { vm: EditExpenseFormVM; backURL?: string } = $props();
	let vm = $state(untrack(() => initial));
	let gateError = $state('');
	// With the expense's own pillar, which may be a custom one.
	const pillarKey = $derived(resolvePillarKey(vm.pillar)?.key);
	const pillars = $derived(
		resolvePillars(vm.pillar).map((p) => ({
			value: p.key,
			label: p.label,
			selected: p.key === pillarKey
		}))
	);
</script>

<div id="expense-action-panel" class="vigil-modal-body">
	{#if backURL}
		<h1 class="text-xl font-semibold">{t('Edit expense')}</h1>
	{:else}
		<PanelHeader title={t('Edit expense')} />
	{/if}
	{#if vm.error || gateError}
		<p class="mt-4 text-sm text-danger" role="alert">{tLabel(vm.error) || tLabel(gateError)}</p>
	{/if}
	{#if vm.missing}
		{#if backURL}
			<a href={backURL} class="portfolio-form-cancel mt-4">{t('Back')}</a>
		{/if}
	{:else}
		{#key vm}
			<form
				class="portfolio-form mt-6 space-y-6"
				method="POST"
				action={vm.action}
				use:enhance={panelEnhance<EditExpenseFormVM>(
					(next) => (vm = next),
					(_, msg) => (gateError = msg || t('Could not save expense. Try again.'))
				)}
			>
				<Field
					id="edit-expense-title"
					name="title"
					label={t('Title')}
					value={vm.title}
					required
					wrapperClass="space-y-2"
				/>
				<Field
					id="edit-expense-amount"
					name="amount"
					label={t('Amount')}
					type="number"
					value={vm.amount}
					required
					wrapperClass="space-y-2"
					min="0.01"
					step="0.01"
				/>
				<Field
					id="edit-expense-date"
					name="occurred_on"
					label={t('Date')}
					type="date"
					value={vm.date}
					required
					wrapperClass="space-y-2"
				/>
				<SelectField
					id="edit-expense-pillar"
					name="pillar"
					label={t('Pillar')}
					required
					wrapperClass="space-y-2"
					options={pillars}
				/>
				{#if vm.categories.length > 0}
					<SelectField
						id="edit-expense-category"
						name="category_id"
						label={t('Category (optional)')}
						wrapperClass="space-y-2"
						options={categoryOptions(vm.categories, vm.selectedCategory, tLabel)}
					/>
				{/if}
				<TextareaField
					id="edit-expense-notes"
					name="notes"
					label={t('Notes')}
					rows={3}
					value={vm.notes}
					wrapperClass="space-y-2"
				/>
				{#if vm.hasPartner}
					<SelectField
						id="edit-expense-split"
						name="split_mode"
						label={t('Split')}
						wrapperClass="space-y-2"
						options={splitModeOptions(vm.splitMode)}
					/>
					<Field
						id="edit-expense-share"
						name="user_share_percent"
						label={t('Your share (%)')}
						type="number"
						value={vm.userSharePercent}
						wrapperClass="space-y-2"
						min="0"
						max="100"
						step="1"
					/>
				{/if}
				<div class="portfolio-form-actions">
					{#if backURL}
						<a href={backURL} class="portfolio-form-cancel">{t('Cancel')}</a>
					{:else}
						<CancelButton />
					{/if}
					<SubmitButton class="portfolio-form-save">{t('Save changes')}</SubmitButton>
				</div>
			</form>
		{/key}
	{/if}
</div>
