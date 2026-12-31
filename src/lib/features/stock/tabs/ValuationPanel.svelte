<script lang="ts">
	// stock.ValuationEditForm / ValuationFormError — whatever the last
	// valuation request answered (hx-target #valuation-edit-panel).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		Field,
		NativeButton,
		SecondaryButton,
		SubmitButton,
		TextareaField
	} from '#lib/components/norviq/index.js';
	import { closeDialog } from '#lib/components/norviq/tui/dialog/index.js';
	import { goto } from '$app/navigation';
	import { positionActionURL } from '#lib/features/portfolio/holdings/client.js';
	import { submitValuation } from '../panels.svelte.js';
	import type { ValuationResult } from '../detail.js';

	let {
		result,
		portfolio
	}: {
		result: ValuationResult | null;
		/** The portfolio the page is of; '' for the default one. */
		portfolio: string;
	} = $props();
	const close = () => closeDialog('valuation-action-dialog');

	async function onsubmit(e: SubmitEvent, symbol: string) {
		e.preventDefault();
		const res = await submitValuation(e.currentTarget as HTMLFormElement, symbol);
		// HX-Redirect was a full navigation.
		if (res && 'redirect' in res)
			await goto(positionActionURL(res.redirect, '', portfolio), { invalidateAll: true });
	}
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
				step="0.01"
				min="0"
				aria-label={t('%@ low', label)}
			/>
			<Field
				name={highName}
				type="number"
				value={highVal}
				placeholder={t('High')}
				required
				step="0.01"
				min="0"
				aria-label={t('%@ high', label)}
			/>
		</div>
	</fieldset>
{/snippet}

{#if result && 'panel' in result && result.panel === 'form'}
	{@const vm = result.vm}
	<div id="valuation-edit-panel" class="portfolio-modal-panel glass-card p-6 md:p-8">
		<h2 class="text-lg font-semibold">{t('Edit valuation - %@', vm.symbol)}</h2>
		<p class="mt-2 text-sm text-muted-foreground">
			{t('Set bear, base, and bull price ranges for your thesis.')}
		</p>
		<form
			class="mt-6 space-y-4"
			method="POST"
			action={'/portfolio/' + vm.symbol + '/valuation/edit'}
			onsubmit={(e) => onsubmit(e, vm.symbol)}
		>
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
				<NativeButton class="portfolio-form-cancel" onclick={close}>{t('Cancel')}</NativeButton>
				<SubmitButton class="portfolio-form-save"
					>{vm.exists ? t('Save valuation') : t('Create valuation')}</SubmitButton
				>
			</div>
		</form>
	</div>
{:else if result && 'panel' in result && result.panel === 'error'}
	<div id="valuation-edit-panel" class="portfolio-modal-panel glass-card p-6 md:p-8">
		<div class="error-banner" role="alert">{tLabel(result.message)}</div>
		<SecondaryButton class="mt-4 px-5" onclick={close}>{t('Close')}</SecondaryButton>
	</div>
{:else}
	<div id="valuation-edit-panel"></div>
{/if}
