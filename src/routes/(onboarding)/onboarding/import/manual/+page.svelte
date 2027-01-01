<script lang="ts">
	// onboarding.ManualPage + ManualForm
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import SecondarySubmitButton from '#lib/components/norviq/SecondarySubmitButton.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import ToastBanner from '#lib/components/norviq/ToastBanner.svelte';
	import VaultTextField from '#lib/components/norviq/VaultTextField.svelte';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const vm = $derived(form?.vm ?? data.vm);

	// Keyed on each submit result so the inputs take the server's values.
	let generation = $state(0);
	const submit = withSpinner(() => async ({ update }) => {
		await update({ reset: false });
		generation++;
	});

	const ready = $derived(
		vm.rows.filter((r) => r.symbol.trim() && r.shares.trim() && r.buyPrice.trim()).length
	);
	const categoryOptions = $derived([
		{ value: 'stock', label: t('Stock'), selected: vm.category === 'stock' },
		{ value: 'etf', label: 'ETF', selected: vm.category === 'etf' },
		{ value: 'crypto', label: t('Crypto'), selected: vm.category === 'crypto' }
	]);
</script>

<svelte:head><title>{t('Add holdings')} - Norviq</title></svelte:head>

<StepFrame
	title={t('Manual entry')}
	lead={t('Add one or more positions, then import them together.')}
	part={data.open ? 3 : undefined}
	back="/onboarding/import"
>
	{#if vm.added}
		<ToastBanner message={t('Positions imported.')} />
	{/if}
	<div class="onboarding-step-card glass-card p-6 md:p-8">
		{#key generation}
			<form method="POST" action="/onboarding/import/manual" id="manual-form" use:enhance={submit}>
				<input type="hidden" name="row_count" value={String(vm.rows.length)} />
				<FormErrorBanner message={tLabel(vm.error)} />
				<div class="mb-6 grid gap-4 md:grid-cols-2">
					<SelectField
						id="category"
						name="category"
						label={t('Category')}
						options={categoryOptions}
					/>
					<VaultTextField
						label={t('Buy date (all rows)')}
						name="buy_date"
						inputType="date"
						value={vm.buyDate}
						required
					/>
				</div>
				<div class="space-y-4">
					{#each vm.rows as row, i (i)}
						<fieldset class="manual-row onboarding-field-card">
							<legend class="px-1 text-sm font-semibold text-muted-foreground"
								>{t('Position %@', i + 1)}</legend
							>
							<div class="mt-2 grid gap-4 md:grid-cols-3">
								<VaultTextField
									label={t('Symbol')}
									name="row_{i}_symbol"
									placeholder="AAPL"
									value={row.symbol}
									required
								/>
								<VaultTextField
									label={t('Shares')}
									name="row_{i}_shares"
									placeholder="10"
									value={row.shares}
									required
								/>
								<VaultTextField
									label={t('Buy price')}
									name="row_{i}_buy_price"
									placeholder="150.00"
									value={row.buyPrice}
									required
								/>
							</div>
						</fieldset>
					{/each}
				</div>
				<p class="mt-4 text-sm text-muted-foreground">{t('%@ position(s) ready', ready)}</p>
				<div class="mt-6 flex flex-wrap gap-3">
					<SubmitButton class="min-h-11 w-auto px-6" name="action" value="continue"
						>{t('Import and continue')}</SubmitButton
					>
					{#if vm.rows.length < 25}
						<SecondarySubmitButton class="min-h-11 px-6" name="action" value="add_row"
							>{t('Add row')}</SecondarySubmitButton
						>
					{/if}
				</div>
			</form>
		{/key}
	</div>
</StepFrame>
