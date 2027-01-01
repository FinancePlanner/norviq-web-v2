<script lang="ts">
	// onboarding.ManualPage + ManualForm
	import { tick } from 'svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import SecondarySubmitButton from '#lib/components/norviq/SecondarySubmitButton.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import ToastBanner from '#lib/components/norviq/ToastBanner.svelte';
	import VaultTextField from '#lib/components/norviq/VaultTextField.svelte';
	import { countScreens } from '#lib/features/auth-onboarding/onboarding/count-screens.svelte.js';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const vm = $derived(form?.vm ?? data.vm);
	// Not when opened from Settings by someone who finished onboarding before.
	countScreens(() => (data.open ? 'holdings_manual' : null));
	const refused = $derived(form && 'refused' in form ? form.refused : undefined);
	/** Onboarding ended here, when some of them were saved. */
	const next = $derived(form && 'next' in form ? form.next : undefined);
	const Import = $derived(next ? SecondarySubmitButton : SubmitButton);

	let message = $state<HTMLElement>();
	// Keyed on each submit result so the inputs take the server's values.
	let generation = $state(0);
	const submit = withSpinner(() => async ({ update }) => {
		await update({ reset: false });
		generation++;
		await tick();
		// The button that had the focus is gone.
		message?.focus();
	});

	/** Rows with something in every field. Not known without JavaScript. */
	let ready = $state<number>();
	function countReady(fields: HTMLFormElement) {
		const rows = [...fields.querySelectorAll('.manual-row')];
		ready = rows.filter((row) =>
			[...row.querySelectorAll('input')].every(({ value }) => value.trim())
		).length;
	}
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
	part={data.open || next ? 3 : undefined}
	back={next ? undefined : data.open ? '/onboarding/import' : '/settings/integrations'}
>
	{#if refused}
		<div class="refused glass-card" role="alert" tabindex="-1" bind:this={message}>
			<p>
				{vm.added
					? t('Some of your holdings were not saved. The others are in your portfolio.')
					: t('None of these holdings were saved.')}
			</p>
			<ul>
				{#each refused as { symbols, why } (why)}
					<li><strong>{symbols}{why && ':'}</strong> {tLabel(why)}</li>
				{/each}
			</ul>
		</div>
	{:else if vm.added}
		<ToastBanner message={t('Positions imported.')} />
	{/if}
	{#if next}
		<PrimaryButton href={next} class="min-h-12 px-6">{t('Continue')}</PrimaryButton>
	{/if}
	<div class="onboarding-step-card glass-card p-6 md:p-8">
		{#key generation}
			<form
				method="POST"
				action="/onboarding/import/manual"
				id="manual-form"
				use:enhance={submit}
				oninput={(event) => countReady(event.currentTarget)}
				{@attach countReady}
			>
				<input type="hidden" name="row_count" value={String(vm.rows.length)} />
				{#if next}<input type="hidden" name="ended" value="1" />{/if}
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
				<p class="mt-4 min-h-5 text-sm text-muted-foreground">
					{ready === undefined ? '' : t('%@ position(s) ready', ready)}
				</p>
				<div class="mt-6 flex flex-wrap gap-3">
					<Import class="min-h-11 w-auto px-6" name="action" value="continue"
						>{t('Import and continue')}</Import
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

<style>
	.refused {
		padding: var(--space-4);
		font-size: var(--text-subhead);
	}
	.refused:focus {
		outline: none;
	}
	.refused p {
		margin: 0;
		color: var(--color-loss);
		font-weight: 600;
	}
	.refused ul {
		display: grid;
		gap: var(--space-1);
		margin: var(--space-2) 0 0;
		padding: 0;
		overflow-wrap: anywhere;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
</style>
