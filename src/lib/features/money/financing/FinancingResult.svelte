<script lang="ts">
	// financing.Result(vm, isPro) — the projection panel swapped into #financing-result.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { PrimaryButton, SubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import { formatFloat } from '#lib/format.js';
	import { benchmarkTitle, money, showGuidanceBand, type ResultViewModel } from './financing.js';

	let { vm, isPro, onsave }: { vm: ResultViewModel; isPro: boolean; onsave: SubmitFunction } =
		$props();
</script>

<vigil.Panel class="space-y-5 rounded-lg p-7" titleID="financing-result-panel">
	{#if vm.saved}
		<p class="rounded-lg bg-success/10 p-4 font-semibold text-success">
			{t('Plan saved. Future installments now appear in Expenses.')}
		</p>
	{/if}
	<div>
		<p class="command-metric-label">{t('Projection')}</p>
		<h2 class="mt-2 text-2xl font-semibold">{vm.title}</h2>
	</div>
	<div class="grid grid-cols-2 gap-3">
		<div class="rounded-lg border border-black/5 p-4">
			<p class="text-xs text-muted-foreground">{t('Monthly')}</p>
			<p class="mt-1 text-xl font-semibold tabular-nums">{money(vm.monthlyPayment, vm.currency)}</p>
		</div>
		<div class="rounded-lg border border-black/5 p-4">
			<p class="text-xs text-muted-foreground">{t('Total paid')}</p>
			<p class="mt-1 text-xl font-semibold tabular-nums">{money(vm.totalPaid, vm.currency)}</p>
		</div>
	</div>
	<div class="rounded-lg border border-black/5 p-4">
		<p class="font-semibold">{tLabel(vm.cashFlowStatus)}</p>
		<p class="mt-2 text-sm text-muted-foreground">{tLabel(vm.cashFlowMessage)}</p>
	</div>
	<div class="space-y-2 rounded-lg border border-black/5 p-4">
		<p class="command-metric-label">{t('Debt-service guidance')}</p>
		<p class="font-semibold">{tLabel(benchmarkTitle(vm))}</p>
		{#if vm.benchmarkRatio !== null}
			<p class="text-sm">
				{t('Calculated ratio:')}
				<span class="font-semibold tabular-nums">{formatFloat(vm.benchmarkRatio, 1)}%</span>
				{#if vm.incomeBasis !== null}
					<span class="opacity-55"> {t('of %@ income', vm.incomeBasis)}</span>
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
</vigil.Panel>
