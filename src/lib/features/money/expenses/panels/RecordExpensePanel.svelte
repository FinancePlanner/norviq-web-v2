<script lang="ts" module>
	/** Loads the scan's own chunk: most spends are typed. Tests swap `load`. */
	export const scanChunk = { load: () => import('../../ReceiptScanControls.svelte') };
</script>

<script lang="ts">
	// expenses.RecordExpensePanel (modals.templ). Posts to /expenses/record.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import Field from '#lib/components/norviq/Field.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import TextareaField from '#lib/components/norviq/TextareaField.svelte';
	import { amountNoteClass, ExpenseFields } from '../expense-fields.svelte.js';
	import { panelEnhance } from '../panel.js';
	import {
		categoryOptions,
		pillarOptions,
		splitModeOptions,
		type RecordExpenseFormVM
	} from '../vm.js';
	import ReceiptHiddenFields from '../ReceiptHiddenFields.svelte';
	import PanelHeader from './PanelHeader.svelte';
	import CancelButton from './CancelButton.svelte';

	/** `backURL`: where Cancel goes when the form is a page of its own, not in the dialog. */
	let { vm: initial, backURL }: { vm: RecordExpenseFormVM; backURL?: string } = $props();
	let vm = $state(untrack(() => initial));
	let gateError = $state('');
	// Written when the user changes the budget's currency.
	let budget = $derived(vm.budget);

	// Kept apart from `vm`, so a failed save loses neither the date nor the scan.
	const fields = untrack(
		() => new ExpenseFields({ ...initial, date: '', category: initial.selectedCategory })
	);
</script>

<div id="expense-action-panel" class="vigil-modal-body">
	<PanelHeader title={t('Record spend')} {backURL} />
	{#if vm.error || gateError}
		<p class="mt-4 text-sm text-danger" role="alert">{tLabel(vm.error) || tLabel(gateError)}</p>
	{/if}
	<div class="mt-4 min-h-20">
		{#await scanChunk.load() then { default: ReceiptScanControls }}
			<ReceiptScanControls
				{fields}
				context={() => ({ budget, categories: vm.categories })}
				onbudget={(currency) => (budget = budget && { ...budget, currency })}
				amountID="expense-amount"
			/>
		{:catch}
			<p class="text-sm text-danger" role="alert">
				{t('Couldn’t load receipt scanning. Enter the expense manually.')}
			</p>
		{/await}
	</div>
	{#key vm}
		<form
			class="portfolio-form mt-6 space-y-6"
			method="POST"
			action="/expenses/record"
			use:enhance={panelEnhance<RecordExpenseFormVM>(
				(next) => (vm = next),
				(_, msg) => (gateError = msg || t('Could not save expense. Try again.'))
			)}
		>
			<input type="hidden" name="month" value={vm.monthQuery} />
			<Field
				id="expense-title"
				name="title"
				label={t('Title')}
				bind:value={fields.title}
				required
				wrapperClass="space-y-2"
			/>
			<Field
				id="expense-amount"
				name="amount"
				label={t('Amount')}
				type="number"
				aria-describedby={fields.amountNote ? 'expense-amount-note' : undefined}
				bind:value={fields.amount}
				required
				wrapperClass="space-y-2"
				min="0.01"
				step="0.01"
			/>
			{#if fields.amountNote}
				<p id="expense-amount-note" class={amountNoteClass(fields)} role="alert">
					{fields.amountNote}
				</p>
			{/if}
			<SelectField
				id="expense-pillar"
				name="pillar"
				label={t('Pillar')}
				required
				wrapperClass="space-y-2"
				options={pillarOptions(fields.pillar)}
				bind:value={fields.pillar}
			/>
			{#if vm.categories.length > 0}
				<SelectField
					id="expense-category"
					name="category_id"
					label={t('Category (optional)')}
					wrapperClass="space-y-2"
					options={categoryOptions(vm.categories, fields.category, tLabel)}
					bind:value={fields.category}
				/>
			{/if}
			<Field
				id="expense-date"
				name="occurred_on"
				label={t('Date')}
				type="date"
				wrapperClass="space-y-2"
				bind:value={fields.date}
			/>
			<TextareaField
				id="expense-notes"
				name="notes"
				label={t('Notes')}
				rows={3}
				wrapperClass="space-y-2"
				bind:value={fields.notes}
			/>
			<ReceiptHiddenFields receipt={fields.receipt} />
			{#if vm.hasPartner}
				<SelectField
					id="expense-split"
					name="split_mode"
					label={t('Split')}
					wrapperClass="space-y-2"
					options={splitModeOptions(vm.splitMode)}
				/>
				<Field
					id="expense-share"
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
				<CancelButton {backURL} />
				<SubmitButton class="portfolio-form-save">{t('Save expense')}</SubmitButton>
			</div>
		</form>
	{/key}
</div>
