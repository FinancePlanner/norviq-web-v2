<script lang="ts">
	// onboarding.QuestionnairePage (native form post, as in Go)
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import NativeInput from '#lib/components/norviq/NativeInput.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';

	const goals = [
		['build_wealth', t('Build long-term wealth')],
		['track_portfolio', t('Track portfolio performance')],
		['control_spending', t('Control monthly spending')],
		['replace_spreadsheets', t('Replace spreadsheets')]
	];
	const painPoints = [
		['scattered_accounts', t('Accounts are scattered')],
		['unclear_progress', t('Progress is hard to read')],
		['manual_tracking', t('Manual tracking is slow')],
		['budget_blindspots', t('Budget blind spots')]
	];
	const holdings = [
		['import_csv', t('Import broker CSV')],
		['manual_entry', t('Add manually')],
		['later', t('Set up later')]
	];
	const spending = [
		['monthly_budget', t('Monthly budget')],
		['recurring_expenses', t('Recurring expenses')],
		['partner_expenses', t('Partner expenses')]
	];
</script>

{#snippet radioOption(name: string, value: string, label: string)}
	<label class="onboarding-option">
		<NativeInput type="radio" {name} {value} class="mr-2" required={value === 'build_wealth'} />
		{tLabel(label)}
	</label>
{/snippet}

{#snippet checkboxOption(name: string, value: string, label: string)}
	<label class="onboarding-option block">
		<NativeInput type="checkbox" {name} {value} class="mr-2" />
		{tLabel(label)}
	</label>
{/snippet}

<svelte:head><title>{t('Personalize Norviq')} - Norviq</title></svelte:head>

<div class="onboarding-page onboarding-modern-page">
	<div class="onboarding-hero onboarding-step-card glass-card p-8 md:p-10">
		<h1 class="onboarding-title">{t('Shape your Norviq setup')}</h1>
		<p class="onboarding-lead mt-3 max-w-2xl">
			{t('Your answers decide what Norviq suggests first.')}
		</p>
		<form method="POST" action="/onboarding/questionnaire" class="mt-8 space-y-7 text-left">
			<fieldset>
				<legend class="field-label">{t('Main goal')}</legend>
				<div class="mt-3 grid gap-3 md:grid-cols-2">
					{#each goals as [value, label] (value)}
						{@render radioOption('goal', value, label)}
					{/each}
				</div>
			</fieldset>
			<fieldset>
				<legend class="field-label">{t('Current friction')}</legend>
				<div class="mt-3 grid gap-3 md:grid-cols-2">
					{#each painPoints as [value, label] (value)}
						{@render checkboxOption('pain_points', value, label)}
					{/each}
				</div>
			</fieldset>
			<div class="grid gap-6 md:grid-cols-2">
				<fieldset>
					<legend class="field-label">{t('Holdings setup')}</legend>
					<div class="mt-3 space-y-3">
						{#each holdings as [value, label] (value)}
							{@render checkboxOption('holdings_preference', value, label)}
						{/each}
					</div>
				</fieldset>
				<fieldset>
					<legend class="field-label">{t('Spending focus')}</legend>
					<div class="mt-3 space-y-3">
						{#each spending as [value, label] (value)}
							{@render checkboxOption('spending_preference', value, label)}
						{/each}
					</div>
				</fieldset>
			</div>
			<div class="flex flex-wrap items-center gap-3 pt-2">
				<SubmitButton class="w-auto px-8">{t('Continue setup')}</SubmitButton>
				<span class="text-sm text-muted-foreground"
					>{t('You can change every setup choice later.')}</span
				>
			</div>
		</form>
	</div>
</div>
