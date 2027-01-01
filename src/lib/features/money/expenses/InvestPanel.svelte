<script lang="ts">
	// What the month's plan has for investing, as a purchase of the chosen fund.
	import { enhance } from '$app/forms';
	import { tick, untrack } from 'svelte';
	import { Field, SecondarySubmitButton } from '#lib/components/norviq/index.js';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import type { PlannerViewModel, SpendToUnitsVM } from './vm.js';

	let {
		vm,
		error,
		onsetup
	}: {
		vm: PlannerViewModel;
		/** Why the last choice of a fund was refused. */
		error: string;
		onsetup: () => void;
	} = $props();

	const capacity = $derived(vm.capacity);
	// A budget that the month has, or may have, is not to be set up.
	const hasNone = $derived(!vm.hasSnapshot && !vm.budgetFailed);
	// Without scripts a refusal is a new page, with the form open again.
	let choosing = $state(untrack(() => error !== ''));

	// The backend's sentence. What it says is in the text below; any other one is shown.
	const KNOWN_DISCLAIMER = 'Equivalent at last price. Not an order. Not financial advice.';

	const overspent = (row: SpendToUnitsVM['overspend'][number], symbol: string) => {
		const { amount, units, planned } = row;
		if (planned)
			return units
				? t('%@ over plan, %@ %@ not bought', amount, units, symbol)
				: t('%@ over plan', amount);
		if (planned === false)
			return units
				? t('%@ not in plan, %@ %@ not bought', amount, units, symbol)
				: t('%@ not in plan', amount);
		return units
			? t('%@ more than planned, %@ %@ not bought', amount, units, symbol)
			: t('%@ more than planned', amount);
	};
</script>

{#snippet restOfTargets()}
	{t('That is what you have not spent of this month’s spending targets.')}
{/snippet}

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
		{#if capacity.hasSurplus}
			<p class="mt-1 text-footnote text-muted-foreground">
				{#if capacity.source === 'investment'}
					{t('That is this month’s investment target, less what went over plan.')}
				{:else if capacity.source === 'spending'}
					{@render restOfTargets()}
				{:else}
					{t(
						'That comes from the month’s investment target or, without one, from its spending targets.'
					)}
				{/if}
			</p>
		{/if}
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
						<span class="font-medium text-foreground"
							>{row.title === 'Unbudgeted spending' ? t('Unbudgeted spending') : row.title}</span
						>:
						{overspent(row, capacity.symbol)}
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
			class={['mt-3 flex-wrap items-end gap-2', choosing && 'flex']}
			method="POST"
			action="?/dcaTicker"
			use:enhance={withSpinner(({ formElement }) => async ({ result, update }) => {
				await update();
				if (result.type !== 'success') return;
				choosing = false;
				await tick();
				formElement
					.closest('section')
					?.querySelector<HTMLElement>(`[aria-controls="${formElement.id}"]`)
					?.focus();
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
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? 'expenses-dca-error' : undefined}
				/>
			</div>
			<SecondarySubmitButton class="!w-auto shrink-0">{t('Set ticker')}</SecondarySubmitButton>
			{#if error}
				<p
					id="expenses-dca-error"
					class="basis-full text-footnote text-[var(--color-danger)]"
					role="alert"
				>
					{tLabel(error)}
				</p>
			{/if}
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
		<p class="mt-1 text-footnote text-muted-foreground">{@render restOfTargets()}</p>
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
