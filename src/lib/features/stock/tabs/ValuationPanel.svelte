<script lang="ts">
	// stock.ValuationEditForm — one opening of the form of a stock's own cases.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		Field,
		FormErrorBanner,
		NativeButton,
		SubmitButton,
		TextareaField
	} from '#lib/components/norviq/index.js';
	import { closeDialog } from '#lib/components/norviq/tui/dialog/index.js';
	import { oneAtATime } from '#lib/features/portfolio/holdings/client.js';
	import type { ValuationFormVM } from '../detail.js';

	let {
		vm,
		onsubmit
	}: {
		vm: ValuationFormVM;
		/** Saves the form. It answers why that failed, '' when there is nothing to say. */
		onsubmit: (form: HTMLFormElement) => Promise<string>;
	} = $props();

	/** Why the last save failed, said over what was typed. */
	let failed = $state('');
	const send = oneAtATime(async (form: HTMLFormElement) => {
		failed = '';
		failed = await onsubmit(form);
	});
</script>

{#snippet rangeFields(
	label: string,
	lowName: string,
	highName: string,
	lowVal: string,
	highVal: string
)}
	<fieldset class="space-y-2">
		<legend class="field-label">{tLabel(label)}</legend>
		<div class="grid grid-cols-2 gap-3">
			<Field
				name={lowName}
				type="number"
				value={lowVal}
				placeholder={t('Low')}
				required
				step="any"
				min="0"
				aria-label={t('%@ low', label)}
			/>
			<Field
				name={highName}
				type="number"
				value={highVal}
				placeholder={t('High')}
				required
				step="any"
				min="0"
				aria-label={t('%@ high', label)}
			/>
		</div>
	</fieldset>
{/snippet}

<div id="valuation-edit-panel" class="portfolio-modal-panel glass-card p-6 md:p-8">
	<h2 class="text-lg font-semibold">{t('Edit valuation - %@', vm.symbol)}</h2>
	<p class="mt-2 text-sm text-muted-foreground">
		{t('Set bear, base, and bull price ranges for your thesis.')}
	</p>
	<form
		class="mt-6 space-y-4"
		method="POST"
		action={'/portfolio/' + vm.symbol + '/valuation/edit'}
		onsubmit={(e) => {
			e.preventDefault();
			void send(e.currentTarget);
		}}
	>
		<FormErrorBanner message={failed} />
		<div class="grid gap-4 sm:grid-cols-2">
			{@render rangeFields(t('Bear case'), 'bear_low', 'bear_high', vm.bearLow, vm.bearHigh)}
			{@render rangeFields(t('Base case'), 'base_low', 'base_high', vm.baseLow, vm.baseHigh)}
			{@render rangeFields(t('Bull case'), 'bull_low', 'bull_high', vm.bullLow, vm.bullHigh)}
		</div>
		<Field
			id="valuation-target-date"
			name="target_date"
			label={t('Target date')}
			type="date"
			value={vm.targetDate}
			wrapperClass="space-y-2"
		/>
		<TextareaField
			id="valuation-rationale"
			name="rationale"
			label={t('Rationale')}
			value={vm.rationale}
			rows={4}
			wrapperClass="space-y-2"
		/>
		<div class="portfolio-form-actions">
			<NativeButton
				class="portfolio-form-cancel"
				onclick={() => closeDialog('valuation-action-dialog')}>{t('Cancel')}</NativeButton
			>
			<SubmitButton class="portfolio-form-save"
				>{vm.exists ? t('Save valuation') : t('Create valuation')}</SubmitButton
			>
		</div>
	</form>
</div>
