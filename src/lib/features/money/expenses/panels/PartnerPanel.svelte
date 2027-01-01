<script lang="ts">
	// expenses.PartnerPanel (modals.templ). Posts to /expenses/partner.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import Field from '#lib/components/norviq/Field.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import { panelEnhance } from '../panel.js';
	import type { PartnerFormVM } from '../vm.js';
	import PanelHeader from './PanelHeader.svelte';
	import CancelButton from './CancelButton.svelte';

	/** `backURL`: where Cancel goes when the form is a page of its own, not in the dialog. */
	let { vm: initial, backURL }: { vm: PartnerFormVM; backURL?: string } = $props();
	let vm = $state(untrack(() => initial));
</script>

<div id="expense-action-panel" class="vigil-modal-body">
	<PanelHeader title={t('Household partner')} {backURL} />
	{#if vm.error}
		<p class="mt-4 text-sm text-danger" role="alert">{tLabel(vm.error)}</p>
	{/if}
	{#key vm}
		<form
			class="portfolio-form mt-6 space-y-6"
			method="POST"
			action="/expenses/partner"
			use:enhance={panelEnhance<PartnerFormVM>(
				(next) => (vm = next),
				(_, msg) => (vm = { ...vm, error: msg || t('Could not save partner profile.') })
			)}
		>
			<Field
				id="partner-name"
				name="display_name"
				label={t('Display name')}
				value={vm.displayName}
				wrapperClass="space-y-2"
			/>
			<Field
				id="partner-default-share"
				name="default_share_percent"
				label={t('Your default share (%)')}
				type="number"
				value={vm.defaultSharePercent}
				wrapperClass="space-y-2"
				min="0"
				max="100"
				step="1"
				aria-describedby="partner-default-share-hint"
			/>
			<p id="partner-default-share-hint" class="text-sm text-muted-foreground">
				{t(
					'New shared items start at this split. Leave blank to keep starting them at 100%. Existing items are not changed.'
				)}
			</p>
			<div class="portfolio-form-actions">
				<CancelButton {backURL} />
				<SubmitButton class="portfolio-form-save">{t('Save partner')}</SubmitButton>
			</div>
		</form>
	{/key}
</div>
