<script lang="ts">
	// tax.marketAdmissionPanel (ES) and tax.fundClassificationPanel (DE).
	// Go posted to /tax/instruments/{id}/market-admission | fund-classification;
	// here /tax?/marketAdmission&id=… | /tax?/fundClassification&id=….
	import { t } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import {
		CheckboxField,
		SecondarySubmitButton,
		SelectField,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import {
		fundClassification,
		listingExchange,
		marketInstruments,
		staticOptions
	} from '../helpers.js';
	import type { TaxPageViewModel } from '../types.js';

	let { vm, kind }: { vm: TaxPageViewModel; kind: 'market-admission' | 'fund-classification' } =
		$props();

	const instruments = $derived(marketInstruments(vm));
</script>

{#if kind === 'fund-classification'}
	<section class="glass-card mt-8 p-6">
		<h2 class="text-xl font-semibold">{t('Fund partial exemptions (Germany, InvStG §20)')}</h2>
		<p class="mt-2 max-w-3xl text-sm text-muted-foreground">
			{t(
				'Classify funds and ETFs from their legal documents. Funds left as Unknown are not included in estimates.'
			)}
		</p>
		<div class="mt-5 grid gap-3 lg:grid-cols-2">
			{#if instruments.length === 0}
				<p class="rounded-lg border border-current/10 p-4 text-sm text-muted-foreground">
					{t('No investment instruments are available for classification.')}
				</p>
			{/if}
			{#each instruments as instrument (instrument.id)}
				<form
					method="POST"
					action="/tax?/fundClassification&id={instrument.id}"
					use:enhance={withSpinner()}
					class="rounded-lg border border-current/10 p-4"
				>
					<input type="hidden" name="jurisdiction" value={vm.jurisdiction} /><input
						type="hidden"
						name="taxYear"
						value={vm.taxYear}
					/>
					<p class="font-semibold">{instrument.symbol}</p>
					<div class="mt-3 flex gap-2">
						<SelectField
							name="classification"
							class="flex-1"
							options={staticOptions(
								fundClassification(instrument),
								['unknown', t('Unknown')],
								['equity', t('Equity fund (30%)')],
								['mixed', t('Mixed fund (15%)')],
								['real_estate', t('Real-estate fund (60%)')],
								['foreign_real_estate', t('Foreign real-estate fund (80%)')],
								['other', t('Other fund (0%)')]
							)}
						/><SecondarySubmitButton>{t('Save')}</SecondarySubmitButton>
					</div>
				</form>
			{/each}
		</div>
	</section>
{:else}
	<section class="glass-card mt-8 p-6">
		<h2 class="text-xl font-semibold">{t('Market admission (Spain)')}</h2>
		<p class="mt-2 max-w-3xl text-sm text-muted-foreground">
			{t(
				'Listed securities use the two-month reacquisition window. Unlisted securities use one year. Verify the status against a broker statement, regulator registry, or official issuer listing; an exchange code alone is not enough.'
			)}
		</p>
		<div class="mt-5 grid gap-3 lg:grid-cols-2">
			{#if instruments.length === 0}
				<p class="rounded-lg border border-current/10 p-4 text-sm text-muted-foreground">
					{t('No investment instruments are available for classification.')}
				</p>
			{/if}
			{#each instruments as instrument (instrument.id)}
				<form
					method="POST"
					action="/tax?/marketAdmission&id={instrument.id}"
					use:enhance={withSpinner()}
					class="rounded-lg border border-current/10 p-4"
				>
					<input type="hidden" name="jurisdiction" value={vm.jurisdiction} /><input
						type="hidden"
						name="taxYear"
						value={vm.taxYear}
					/>
					<div class="flex items-start justify-between gap-3">
						<div>
							<p class="font-semibold">{instrument.symbol}</p>
							<p class="text-xs text-muted-foreground">
								{t('Primary listing: %@', listingExchange(instrument))}
							</p>
						</div>
						{#if instrument.marketAdmissionStatus === 'unknown'}
							<span class="rounded-full bg-warning px-2.5 py-1 text-xs text-warning"
								>{t('Review')}</span
							>
						{/if}
					</div>
					<div class="mt-3 flex gap-2">
						<SelectField
							name="status"
							class="flex-1"
							options={staticOptions(
								instrument.marketAdmissionStatus,
								['unknown', t('Unknown')],
								['regulated', t('Listed / regulated')],
								['unlisted', t('Unlisted')]
							)}
						/><SecondarySubmitButton>{t('Save')}</SecondarySubmitButton>
					</div>
					<CheckboxField
						name="verified"
						label={t('I verified this status against a broker statement or official listing.')}
						value="true"
						wrapperClass="mt-3 items-start text-xs text-muted-foreground"
						required
					/>
				</form>
			{/each}
		</div>
	</section>
{/if}
