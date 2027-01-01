<script lang="ts">
	// expenses.CategoryPanel (modals.templ). Posts to /expenses/category.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import Field from '#lib/components/norviq/Field.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import { panelEnhance } from '../panel.js';
	import { pillarOptionsWithAll, type CategoryFormVM } from '../vm.js';
	import PanelHeader from './PanelHeader.svelte';
	import CancelButton from './CancelButton.svelte';

	/** `backURL`: where Cancel goes when the form is a page of its own, not in the dialog. */
	let { vm: initial, backURL }: { vm: CategoryFormVM; backURL?: string } = $props();
	let vm = $state(untrack(() => initial));
</script>

<div id="expense-action-panel" class="vigil-modal-body">
	<PanelHeader title={t('Add category')} {backURL} />
	{#if vm.error}
		<p class="mt-4 text-sm text-danger" role="alert">{tLabel(vm.error)}</p>
	{/if}
	{#key vm}
		<form
			class="portfolio-form mt-6 space-y-6"
			method="POST"
			action="/expenses/category"
			use:enhance={panelEnhance<CategoryFormVM>(
				(next) => (vm = next),
				(_, msg) => (vm = { ...vm, error: msg || t('Could not save category.') })
			)}
		>
			<input type="hidden" name="month" value={vm.monthQuery} />
			<Field
				id="category-name"
				name="name"
				label={t('Name')}
				value={vm.name}
				required
				wrapperClass="space-y-2"
			/>
			<SelectField
				id="category-pillar"
				name="pillar"
				label={t('Pillar (optional)')}
				wrapperClass="space-y-2"
				options={pillarOptionsWithAll(vm.pillar)}
			/>
			<div class="portfolio-form-actions">
				<CancelButton {backURL} />
				<SubmitButton class="portfolio-form-save">{t('Save category')}</SubmitButton>
			</div>
		</form>
	{/key}
</div>
