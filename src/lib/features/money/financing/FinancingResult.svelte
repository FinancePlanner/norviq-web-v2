<script lang="ts">
	// financing.Result(vm, isPro) — the projection panel swapped into #financing-result.
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { PrimaryButton, SubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import { formatFloat } from '#lib/format.js';
	import { money } from '#lib/money.js';
	import { benchmarkTitle, showGuidanceBand, type ResultViewModel } from './financing.js';

	let { vm, isPro, onsave }: { vm: ResultViewModel; isPro: boolean; onsave: SubmitFunction } =
		$props();
</script>

<section class="space-y-4">
	{#if vm.saved}
		<p class="rounded-lg bg-success/10 p-4 font-semibold text-success">
			{t('Plan saved. Future installments now appear in Expenses.')}
		</p>
	{/if}
	<div>
		<vigil.PanelHeader title={vm.title} desc={t('Projection')} />
		<div class="figure-strip">
			<vigil.MetricStrip>
				<vigil.Metric
					label={t('Monthly')}
					value={money(vm.monthlyPayment, vm.currency, locale())}
				/>
				<vigil.Metric label={t('Total paid')} value={money(vm.totalPaid, vm.currency, locale())} />
			</vigil.MetricStrip>
		</div>
	</div>
	<div>
		<h3 class="font-semibold">{tLabel(vm.cashFlowStatus)}</h3>
		<p class="mt-1 text-subhead text-muted-foreground">{tLabel(vm.cashFlowMessage)}</p>
	</div>
	<div class="space-y-1 border-t border-border pt-4">
		<vigil.PanelHeader title={t('Debt-service guidance')} />
		<p class="font-semibold">{tLabel(benchmarkTitle(vm))}</p>
		{#if vm.benchmarkRatio !== null}
			<p class="text-sm">
				{t('Calculated ratio:')}
				<span class="font-semibold tabular-nums">{formatFloat(vm.benchmarkRatio, 1)}%</span>
				{#if vm.incomeBasis !== null}
					<span class="text-muted-foreground"> {t('of %@ income', vm.incomeBasis)}</span>
				{/if}
			</p>
		{/if}
		{#if showGuidanceBand(vm)}
			<p class="text-sm text-muted-foreground">
				{t('Published band:')}
				{#if vm.guidanceMinimum !== null && vm.guidanceMaximum !== null}
					{formatFloat(vm.guidanceMinimum, 0)}–{formatFloat(vm.guidanceMaximum, 0)}%
				{:else if vm.guidanceMaximum !== null}
					{t('up to %@%%', formatFloat(vm.guidanceMaximum, 0))}
				{:else if vm.guidanceMinimum !== null}
					{t('from %@%%', formatFloat(vm.guidanceMinimum, 0))}
				{/if}
			</p>
		{:else}
			<p class="text-sm text-muted-foreground">
				{t('There is no standard limit for this country, so the ratio is for information only.')}
			</p>
		{/if}
		<p class="text-xs text-muted-foreground">{tLabel(vm.benchmarkMessage)}</p>
	</div>
	{#if isPro}
		<form method="POST" action="?/save" use:enhance={withSpinner(onsave)}>
			{#each vm.planPayloadFields as [key, value] (key)}
				<input type="hidden" name={key} {value} />
			{/each}
			<SubmitButton class="w-full">{t('Save to Expenses')}</SubmitButton>
		</form>
	{:else}
		<PrimaryButton href="/settings/subscription" class="inline-flex justify-center"
			>{t('Upgrade to save and track')}</PrimaryButton
		>
	{/if}
	<p class="text-xs text-muted-foreground">
		{t(
			'Planning guidance only, not lender approval. Confirm every term against the provider disclosure.'
		)}
	</p>
</section>
