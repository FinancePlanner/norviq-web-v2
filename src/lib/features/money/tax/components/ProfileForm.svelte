<script lang="ts">
	// tax.profileForm (POST /tax/profile → /tax?/profile).
	import { t } from '#lib/i18n/context.svelte.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import { enhance } from '$app/forms';
	import { Field, SelectField, SubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import { profileValue, staticOptions, taxationMode } from '../helpers.js';
	import type { TaxPageViewModel } from '../types.js';

	let { vm }: { vm: TaxPageViewModel } = $props();
</script>

<form method="POST" action="/tax?/profile" use:enhance={withSpinner()} class="glass-card p-6">
	<input type="hidden" name="jurisdiction" value={vm.jurisdiction} /><input
		type="hidden"
		name="taxYear"
		value={vm.taxYear}
	/>
	<h2 class="text-xl font-semibold">{t('Tax profile')}</h2>
	{#if vm.jurisdiction === 'PT'}
		<label class="field-label mt-4"
			>{t('Securities taxation')}
			<SelectField
				name="capitalGainsTaxationMode"
				class="mt-2"
				options={staticOptions(
					taxationMode(vm),
					['jurisdiction_default', t('Use legal default')],
					['autonomous', '28% autonomous taxation'],
					['aggregate_with_income', t('Aggregate with income')]
				)}
			/>
		</label>
		<p class="mt-2 text-xs text-muted-foreground">
			{t(
				'Aggregation can enable eligible five-year loss carryforwards. Short-term gains at the top income band may be aggregated by law.'
			)}
		</p>
	{/if}
	{#if vm.jurisdiction === 'DE'}
		<div class="mt-4 rounded-lg border border-black/10 bg-warning/70 p-4">
			<p class="text-sm font-semibold">{t('German capital income')}</p>
			<div class="mt-3 grid gap-4 sm:grid-cols-2">
				<Field
					name="remainingCapitalIncomeAllowance"
					label={t('Remaining saver allowance')}
					type="number"
					value={profileValue(vm, 'remainingAllowance')}
					placeholder={t('Leave blank if unknown')}
					class="mt-2"
					step="0.01"
					min="0"
				/>
				<SelectField
					name="churchTaxRate"
					label={t('Church tax')}
					class="mt-2"
					options={[
						{ value: '', label: t('None'), selected: profileValue(vm, 'churchTax') === '' },
						{ value: '8', label: '8%', selected: profileValue(vm, 'churchTax') === '8.00' },
						{ value: '9', label: '9%', selected: profileValue(vm, 'churchTax') === '9.00' }
					]}
				/>
			</div>
			<p class="mt-2 text-xs text-muted-foreground">
				{t(
					'Enter only the allowance still unused across all banks and brokers. German securities use FIFO separately per depot.'
				)}
			</p>
		</div>
	{/if}
	<div class="mt-4 grid gap-4 sm:grid-cols-2">
		<SelectField
			name="filingStatus"
			label={t('Filing status')}
			class="mt-2"
			options={staticOptions(
				profileValue(vm, 'filing'),
				['single', t('Single')],
				['married_joint', t('Married jointly')],
				['married_separate', t('Married separately')],
				['domestic_partnership', t('Domestic partnership')]
			)}
		/>
		<Field
			name="reportingCurrency"
			label={t('Reporting currency')}
			value={profileValue(vm, 'currency')}
			class="mt-2"
			maxlength={3}
		/>
		<Field
			name="primaryName"
			label={t('Primary taxpayer')}
			value={profileValue(vm, 'primary')}
			required
			class="mt-2"
		/>
		<Field
			name="partnerName"
			label={t('Spouse or partner')}
			value={profileValue(vm, 'partner')}
			placeholder={t('Optional for single filers')}
			class="mt-2"
		/>
		<Field
			name="income"
			label={t('Estimated taxable income')}
			type="number"
			value={profileValue(vm, 'income')}
			required
			class="mt-2"
			step="0.01"
			min="0"
		/>
		<Field
			name="marginalRate"
			label={t('Marginal rate (%)')}
			type="number"
			value={profileValue(vm, 'marginal')}
			class="mt-2"
			step="0.01"
			min="0"
			max="100"
		/>
		<Field
			name="shortTermRate"
			label={t('Short-term rate (%)')}
			type="number"
			value={profileValue(vm, 'short')}
			class="mt-2"
			step="0.01"
			min="0"
			max="100"
		/>
		<Field
			name="longTermRate"
			label={t('Long-term rate (%)')}
			type="number"
			value={profileValue(vm, 'long')}
			class="mt-2"
			step="0.01"
			min="0"
			max="100"
		/>
		<Field
			name="priorShortLoss"
			label={t('Short-term carryover')}
			type="number"
			value={profileValue(vm, 'shortLoss')}
			class="mt-2"
			step="0.01"
		/>
		<Field
			name="priorLongLoss"
			label={t('Long-term carryover')}
			type="number"
			value={profileValue(vm, 'longLoss')}
			class="mt-2"
			step="0.01"
		/>
	</div>
	<h3 class="mt-6 font-semibold">{t('Account classification')}</h3>
	<div class="mt-3 space-y-3">
		{#each vm.context.accounts as account (account.id)}
			<div class="rounded-lg border border-current/10 p-4">
				<input type="hidden" name="account_id" value={account.id} />
				<p class="font-medium">{account.displayName}</p>
				<MetaLine items={[account.broker, account.baseCurrency]} />
				<div class="mt-3 grid gap-3 sm:grid-cols-3">
					<SelectField
						name={'owner_' + account.id}
						label={t('Owner')}
						class="mt-1"
						options={[
							{
								value: 'primary',
								label: t('Primary'),
								selected: account.ownerMemberId == null || account.ownerMemberId === 'primary'
							},
							{
								value: 'partner',
								label: t('Partner'),
								selected: account.ownerMemberId === 'partner'
							}
						]}
					/>
					<SelectField
						name={'wrapper_' + account.id}
						label={t('Wrapper')}
						class="mt-1"
						options={staticOptions(
							account.wrapper,
							['taxable', t('Taxable')],
							['traditional_ira', t('Traditional IRA')],
							['roth_ira', t('Roth IRA')],
							['pension', t('Pension')],
							['tax_exempt', t('Tax exempt')],
							['country_specific', t('Country-specific')]
						)}
					/>
					{#if vm.jurisdiction === 'DE'}
						<label class="field-label"
							>{t('Lot matching')}<input
								type="hidden"
								name={'lot_' + account.id}
								value="fifo"
							/><span class="field-input mt-1 block">{t('FIFO per depot')}</span></label
						>
					{:else}
						<SelectField
							name={'lot_' + account.id}
							label={t('Lot matching')}
							class="mt-1"
							options={staticOptions(
								account.lotSelectionMethod,
								['jurisdiction_default', t('Jurisdiction default')],
								['fifo', 'FIFO'],
								['lifo', 'LIFO'],
								['specific_id', t('Specific ID')]
							)}
						/>
					{/if}
				</div>
			</div>
		{/each}
	</div>
	<SubmitButton class="mt-5">{t('Save profile')}</SubmitButton>
</form>
