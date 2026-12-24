<script lang="ts">
	// goals.createForm(vm)
	import { t } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { Field, SelectField, SubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import type { PortfolioListSummary } from './types.js';

	let {
		portfolios,
		onsubmitted
	}: { portfolios: PortfolioListSummary[]; onsubmitted?: () => void } = $props();

	const goalTypes: Option[] = [
		{ value: 'financial_independence', label: t('Financial independence') },
		{ value: 'retirement', label: t('Retirement') },
		{ value: 'home_purchase', label: t('Home purchase') },
		{ value: 'emergency_fund', label: t('Emergency fund') },
		{ value: 'investment_target', label: t('Investment target') },
		{ value: 'custom', label: t('Custom') }
	];
	const riskProfiles: Option[] = [
		{ value: 'conservative', label: t('Conservative (4%)') },
		{ value: 'moderate', label: t('Moderate (6%)'), selected: true },
		{ value: 'aggressive', label: t('Aggressive (8%)') }
	];
	// goalPortfolioOptions: no blank entry, the field is required.
	const portfolioOptions = $derived(
		portfolios.map((p): Option => ({ value: p.id, label: p.name }))
	);
</script>

<form
	id="new-goal"
	class="mt-6 space-y-5"
	method="POST"
	action="?/create"
	use:enhance={withSpinner(() => async ({ update }) => {
		await update();
		// Go answered with a 303 and a full page load, which closed the modal.
		onsubmitted?.();
	})}
>
	<div class="grid gap-4 sm:grid-cols-2">
		<Field
			name="name"
			label={t('Goal name')}
			required
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium sm:col-span-2"
		/>
		<SelectField
			name="goalType"
			label={t('Goal type')}
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			options={goalTypes}
		/>
		<SelectField
			name="riskProfile"
			label={t('Risk profile')}
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			options={riskProfiles}
		/>
		<Field
			name="targetAmount"
			label={t('Target amount')}
			type="number"
			required
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			min="1"
			step="1"
		/>
		<Field
			name="targetDate"
			label={t('Target date')}
			type="date"
			required
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
		/>
		<Field
			name="startingCapital"
			label={t('Starting capital')}
			type="number"
			value="0"
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			min="0"
		/>
		<Field
			name="monthlyContribution"
			label={t('Monthly contribution')}
			type="number"
			value="500"
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			min="0"
		/>
		<Field
			name="baseCurrency"
			label={t('Currency')}
			value="USD"
			required
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			maxlength={3}
		/>
		<SelectField
			name="portfolioId"
			label={t('Portfolio')}
			required
			class="mt-2"
			wrapperClass="block text-sm font-medium"
			options={portfolioOptions}
		/>
		<Field
			name="allocationPercentage"
			label={t('Portfolio share (%)')}
			type="number"
			value="100"
			class="mt-2 w-full"
			wrapperClass="block text-sm font-medium"
			min="1"
			max="100"
		/>
	</div>
	<div class="rounded-lg bg-black/5 p-4 text-sm text-muted-foreground dark:bg-white/5">
		{t('The risk profile sets the expected return. Targets are not adjusted for inflation.')}
	</div>
	<SubmitButton>{t('Create goal')}</SubmitButton>
</form>
