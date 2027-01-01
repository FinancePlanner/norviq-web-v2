<script lang="ts">
	// How the goals share the money. A press saves it at once.
	import { enhance } from '$app/forms';
	import { t } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT } from '../goal-form.js';
	import { problemText } from '../plan-text.js';
	import type { FundingOrder, MoneyPlan } from '../plan-types.js';
	import { createSender } from '../sender.svelte.js';

	interface Props {
		plan: MoneyPlan;
		/** The plan is from before: it could not be loaded again. */
		old: boolean;
		/** A change is not saved yet. */
		trying: boolean;
		/** An answer that may be shown here. */
		onanswer: (answer: object) => void;
	}
	let { plan, old, trying, onanswer }: Props = $props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.changeUnsure);
	let asked = $state('');
	let pressed: HTMLButtonElement | undefined;
	const submit = sender.submit({ settled: () => pressed?.focus() });

	const orders: { value: FundingOrder; label: string }[] = $derived([
		{ value: 'nearest_first', label: t('One after the other') },
		{ value: 'side_by_side', label: t('Side by side') }
	]);
</script>

<form method="POST" action="?/order" use:enhance={submit}>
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
				aria-disabled={sender.busy}
				disabled={trying}
				onclick={(event) => {
					if (active || sender.busy) return;
					asked = value;
					pressed = event.currentTarget;
				}}>{label}</button
			>
		{/each}
	</div>
	<!-- Keeps its line, so that the page stays put when a try starts. -->
	{#if sender.problem && !trying && asked !== plan.fundingOrder}
		<p class="problem" role="alert">{problemText(sender.problem, !old)}</p>
	{:else}
		<p {id}>{trying ? t('Save or undo your change first.') : ''}</p>
	{/if}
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
	.problem {
		/* As wide as the switch, which stays where it is. */
		width: 0;
		min-width: 100%;
		color: var(--color-loss);
	}
	@media (min-width: 80rem) {
		p:not(.problem) {
			position: absolute;
			inset: 100% 0 auto auto;
			white-space: nowrap;
		}
	}
</style>
