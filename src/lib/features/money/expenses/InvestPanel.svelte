<script lang="ts">
	// What is left of the month, as a purchase of the chosen fund.
	import { enhance } from '$app/forms';
	import { Field, SecondarySubmitButton } from '#lib/components/norviq/index.js';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import type { PlannerViewModel } from './vm.js';

	let { vm, onsetup }: { vm: PlannerViewModel; onsetup: () => void } = $props();

	const capacity = $derived(vm.capacity);
	// A budget that the month has, or may have, is not to be set up.
	const hasNone = $derived(!vm.hasSnapshot && !vm.budgetFailed);
	let choosing = $state(false);

	// The backend's sentence. What it says is in the text below; any other one is shown.
	const KNOWN_DISCLAIMER = 'Equivalent at last price. Not an order. Not financial advice.';
</script>

<section id="expenses-dca-panel">
	<vigil.PanelHeader title={t('Invest what is left')}>
		{#snippet trailing()}
			{#if capacity}
				<HeadAction
					aria-expanded={choosing}
					aria-controls="expenses-dca-form"
					onclick={() => (choosing = !choosing)}>{t('Change fund')}</HeadAction
				>
			{:else if hasNone}
				<HeadAction onclick={onsetup}>{t('Set up budget')}</HeadAction>
			{/if}
		{/snippet}
	</vigil.PanelHeader>
	{#if capacity}
		<p class="text-subhead text-muted-foreground">
			{#if capacity.hasSurplus}
				<strong class="font-semibold text-foreground tabular-nums">{capacity.surplus}</strong>
				{capacity.month
					? t(
							'would go to %@ in %@. Not an order, not financial advice.',
							capacity.symbol,
							capacity.month
						)
					: t('would go to %@ this month. Not an order, not financial advice.', capacity.symbol)}
			{:else}
				{t(
					"Whatever you don't spend this month can go to %@. Not an order, not financial advice.",
					capacity.symbol
				)}
			{/if}
		</p>
		{#if capacity.price}
			<p class="mt-1 text-footnote text-muted-foreground tabular-nums">
				{capacity.units
					? t(
							'Equivalent at last price: %@ %@ at %@.',
							capacity.units,
							capacity.symbol,
							capacity.price
						)
					: t('Last price: %@.', capacity.price)}
				{#if capacity.quoteStale}{t('The quote may be stale.')}{/if}
			</p>
		{/if}
		{#if capacity.overspend.length > 0}
			<ul class="mt-2 space-y-1 text-footnote text-muted-foreground tabular-nums">
				{#each capacity.overspend as row, i (i)}
					<li>
						<span class="font-medium text-foreground">{row.title}</span>:
						{row.units
							? t('%@ over plan, %@ %@ not bought', row.amount, row.units, capacity.symbol)
							: t('%@ over plan', row.amount)}
					</li>
				{/each}
			</ul>
		{/if}
		{#if capacity.disclaimer && capacity.disclaimer !== KNOWN_DISCLAIMER}
			<p class="mt-1 text-footnote text-muted-foreground">{tLabel(capacity.disclaimer)}</p>
		{/if}
		<form
			id="expenses-dca-form"
			hidden={!choosing}
			class={['mt-3 items-end gap-2', choosing && 'flex']}
			method="POST"
			action="?/dcaTicker"
			use:enhance={withSpinner(() => async ({ update }) => {
				await update();
				choosing = false;
			})}
		>
			<input type="hidden" name="month" value={vm.monthQuery} />
			<div class="min-w-0 flex-1">
				<Field
					name="symbol"
					label={t('DCA ticker')}
					value={capacity.symbol}
					placeholder="VWCE"
					class="tabular-nums"
					maxlength={12}
					autocomplete="off"
				/>
			</div>
			<SecondarySubmitButton class="!w-auto shrink-0">{t('Set ticker')}</SecondarySubmitButton>
		</form>
		{#if vm.drift?.hasSuggestions && vm.isPro}
			<a
				href="#budget-drift-panel"
				class="mt-2 inline-flex min-h-11 items-center text-subhead font-semibold underline md:min-h-8"
				>{t('Review reallocation')}</a
			>
		{/if}
	{:else if vm.drift}
		<p class="text-subhead">
			<strong class="font-semibold tabular-nums">{t('+%@ leftover', vm.drift.surplusReady)}</strong>
		</p>
		<p class="mt-1 text-footnote text-muted-foreground tabular-nums">
			{t('Investment target %@', vm.drift.investmentTarget)}
		</p>
	{:else if !hasNone}
		<p class="text-subhead text-muted-foreground">{t('Could not load this estimate.')}</p>
	{:else}
		<p class="text-subhead text-muted-foreground">
			{t('Set salary and pillar targets to calculate leftover cash as units of a holding.')}
		</p>
	{/if}
</section>
