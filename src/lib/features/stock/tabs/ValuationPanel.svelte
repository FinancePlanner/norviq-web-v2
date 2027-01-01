<script lang="ts">
	// stock.ValuationEditForm / ValuationFormError — whatever the last
	// valuation request answered (hx-target #valuation-edit-panel).
	import { onDestroy, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		Field,
		FormErrorBanner,
		NativeButton,
		SecondaryButton,
		SubmitButton,
		TextareaField
	} from '#lib/components/norviq/index.js';
	import { closeDialog, openDialog } from '#lib/components/norviq/tui/dialog/index.js';
	import { oneAtATime } from '#lib/features/portfolio/holdings/client.js';
	import { saveValuation } from '../panels.svelte.js';
	import type { ValuationResult } from '../detail.js';

	let { result }: { result: ValuationResult | null } = $props();

	const close = () => closeDialog('valuation-action-dialog');
	let gone = false;
	onDestroy(() => (gone = true));

	/** Why the last save failed, said over what was typed. */
	let failed = $state('');
	$effect.pre(() => {
		void result;
		untrack(() => (failed = ''));
	});
	const send = oneAtATime(async (form: HTMLFormElement, symbol: string) => {
		failed = '';
		const asked = result;
		const reason = await saveValuation(form, symbol);
		if (gone) return;
		if (reason === '') {
			if (result === asked) close();
			await invalidateAll();
			return;
		}
		failed = reason;
		// It was closed in the meantime: what was typed is still there.
		openDialog('valuation-action-dialog');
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
			onsubmit={(e) => {
				e.preventDefault();
				void send(e.currentTarget, vm.symbol);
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
				<NativeButton class="portfolio-form-cancel" onclick={close}>{t('Cancel')}</NativeButton>
				<SubmitButton class="portfolio-form-save"
					>{vm.exists ? t('Save valuation') : t('Create valuation')}</SubmitButton
				>
			</div>
		</form>
	</div>
{:else if result && 'panel' in result && result.panel === 'error'}
	<div id="valuation-edit-panel" class="portfolio-modal-panel glass-card p-6 md:p-8">
		<FormErrorBanner message={failed || result.message} />
		<SecondaryButton class="mt-4 px-5" onclick={close}>{t('Close')}</SecondaryButton>
	</div>
{:else}
	<div id="valuation-edit-panel"></div>
{/if}
