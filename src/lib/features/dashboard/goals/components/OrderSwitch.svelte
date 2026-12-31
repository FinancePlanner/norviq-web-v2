<script lang="ts">
	// How the goals share the money. A press saves it at once.
	import { enhance } from '$app/forms';
	import { t } from '#lib/i18n/context.svelte.js';
	import { submitPlan } from '../plan-form.js';
	import type { FundingOrder, MoneyPlan } from '../plan-types.js';

	let { plan, trying }: { plan: MoneyPlan; /** A change is not saved yet. */ trying: boolean } =
		$props();

	const id = $props.id();
	const orders: { value: FundingOrder; label: string }[] = $derived([
		{ value: 'nearest_first', label: t('One after the other') },
		{ value: 'side_by_side', label: t('Side by side') }
	]);
</script>

<form method="POST" action="?/order" use:enhance={submitPlan}>
	<input type="hidden" name="currency" value={plan.currency} />
	<div class="segmented-control">
		{#each orders as { value, label } (value)}
			{@const active = plan.fundingOrder === value}
			<button
				type={active ? 'button' : 'submit'}
				name="fundingOrder"
				{value}
				class={['segmented-link', active && 'segmented-link-active']}
				aria-pressed={active}
				aria-describedby={trying ? id : undefined}
				disabled={trying}>{label}</button
			>
		{/each}
	</div>
	<!-- Keeps its line, so that the page stays put when a try starts. -->
	<p {id}>{trying ? t('Save or undo your change first.') : ''}</p>
</form>

<style>
	form {
		position: relative;
		max-width: 100%;
	}
	button {
		min-height: 2.75rem;
	}
	button:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}
	p {
		min-height: 1.125rem;
		margin: var(--space-1) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		line-height: 1.125rem;
	}
	@media (min-width: 80rem) {
		p {
			position: absolute;
			inset: 100% 0 auto auto;
			white-space: nowrap;
		}
	}
</style>
