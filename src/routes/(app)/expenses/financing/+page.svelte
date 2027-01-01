<script lang="ts">
	// financing.Page (internal/pages/financing/page.templ).
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { Field, SelectField, SubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import FinancingResult from '#lib/features/money/financing/FinancingResult.svelte';
	import type { ResultViewModel } from '#lib/features/money/financing/financing.js';
	import { money } from '#lib/money.js';

	let { data, form } = $props();

	// No-JS posts land here with `form`; enhanced posts replace the panel only
	// on success, as htmx did (4xx/5xx are not swapped).
	const initial = untrack(() => ({
		form: (form as { result?: ResultViewModel; isPro?: boolean } | null) ?? null,
		isPro: data.isPro
	}));
	let result = $state<ResultViewModel | null>(initial.form?.result ?? null);
	let resultIsPro = $state<boolean>(initial.form?.isPro ?? initial.isPro);

	const swap: SubmitFunction = () => {
		return async ({ result: res }) => {
			if (res.type !== 'success') return;
			const payload = res.data as { result?: ResultViewModel; isPro?: boolean } | undefined;
			if (!payload?.result) return;
			result = payload.result;
			resultIsPro = payload.isPro ?? data.isPro;
		};
	};
</script>

<svelte:head>
	<title>{t('Plan a purchase')} - Norviq</title>
</svelte:head>

<div class="app-page-content vigil-canvas-page financing-modern-page expenses-modern-page">
	<vigil.ModernPageHeader title={t('Plan a purchase')} />
	<div class="money-pair">
		<form method="POST" action="?/simulate" class="space-y-4" use:enhance={withSpinner(swap)}>
			<Field
				id="financing-title"
				name="title"
				label={t('Purchase')}
				placeholder={t('Tesla Model 3')}
				required
			/>
			<div class="grid gap-4 sm:grid-cols-2">
				<SelectField
					id="financing-type"
					name="purchaseType"
					label={t('Type')}
					options={[
						{ value: 'vehicle', label: t('Vehicle') },
						{ value: 'home', label: t('Home or apartment') },
						{ value: 'utility', label: t('Major utility') },
						{ value: 'education', label: t('Education') },
						{ value: 'other', label: t('Other') }
					]}
				/>
				<SelectField
					id="financing-market"
					name="market"
					label={t('Market')}
					options={[
						{ value: 'PT', label: t('Portugal') },
						{ value: 'DE', label: t('Germany') },
						{ value: 'FR', label: t('France') },
						{ value: 'IT', label: t('Italy') },
						{ value: 'ES', label: t('Spain') },
						{ value: 'NL', label: t('Netherlands') },
						{ value: 'PL', label: t('Poland') },
						{ value: 'BR', label: t('Brazil') },
						{ value: 'US', label: t('United States') }
					]}
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<Field
					id="financing-price"
					name="purchaseAmount"
					label={t('Purchase price')}
					type="number"
					required
					min="0.01"
					step="0.01"
				/>
				<Field
					id="financing-deposit"
					name="downPayment"
					label={t('Deposit')}
					type="number"
					value="0"
					min="0"
					step="0.01"
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<Field
					id="financing-term"
					name="termMonths"
					label={t('Months')}
					type="number"
					value="84"
					required
					min="1"
					max="480"
				/>
				<Field
					id="financing-date"
					name="firstPaymentDate"
					label={t('First payment')}
					type="date"
					required
				/>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<Field
					id="financing-payment"
					name="monthlyPayment"
					label={t('Quoted monthly payment')}
					type="number"
					min="0"
					step="0.01"
				/>
				<Field
					id="financing-rate"
					name="nominalRate"
					label={t('Nominal annual rate (%)')}
					type="number"
					min="0"
					step="0.01"
				/>
			</div>
			<Field
				id="financing-effective"
				name="effectiveRate"
				label={t('Disclosed TAEG / APR / CET (%)')}
				type="number"
				min="0"
				step="0.01"
			/>
			<SubmitButton class="w-full">{t('Simulate affordability')}</SubmitButton>
		</form>
		<div id="financing-result">
			{#if result}
				<FinancingResult vm={result} isPro={resultIsPro} onsave={swap} />
			{:else}
				<vigil.PanelHeader title={t('See the full payment impact')} />
				<p class="text-subhead text-muted-foreground">
					{t(
						'See whether you still reach your savings target while paying the plan. Future installments stay separate from what you have already spent.'
					)}
				</p>
			{/if}
		</div>
	</div>
	{#if data.plans.length > 0}
		<section class="money-section">
			<vigil.PanelHeader title={t('Tracked commitments')} />
			<ul>
				{#each data.plans as plan, i (i)}
					<li
						class="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-border py-3 text-subhead"
					>
						<div class="min-w-0 flex-1 basis-40">
							<h3 class="font-medium wrap-anywhere">{plan.title}</h3>
							<MetaLine
								class="text-footnote text-muted-foreground"
								items={[plan.market, t('%@ months', plan.termMonths)]}
							/>
						</div>
						<p class="ml-auto font-medium tabular-nums">
							{t('%@ / month', money(plan.monthlyPayment, plan.currency, locale()))}
						</p>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
