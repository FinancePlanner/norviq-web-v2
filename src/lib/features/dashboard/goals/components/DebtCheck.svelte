<script lang="ts">
	// Asks whether a balance is right. The server only works out an estimate between two answers.
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { isDateRefusal } from '../plan-state.js';
	import { exactAmount } from '../plan-text.js';
	import type { DebtToCheck } from '../plan-types.js';
	import { createSender } from '../sender.svelte.js';

	let { debt, onanswer }: { debt: DebtToCheck; onanswer: (answer: unknown) => void } = $props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer(answer));
	let step = $state<'ask' | 'correct' | 'right' | 'saved'>('ask');
	let line: HTMLElement | undefined = $state();
	let field: HTMLInputElement | undefined = $state();

	const text = $derived.by(() => {
		if (step === 'right') return t('Thanks.');
		if (step === 'saved') return tLabel('The balance is saved.');
		return t('Is %@ what you still owe?', exactAmount(debt.balance, debt.currency));
	});

	/** The button that was pressed goes away, so the focus moves on. */
	async function go(to: typeof step) {
		if (sender.busy) return;
		sender.clear();
		step = to;
		await tick();
		(to === 'correct' ? field : line)?.focus();
	}
</script>

<li>
	<p id="{id}-line" bind:this={line} tabindex="-1"><strong>{debt.name}</strong> {text}</p>
	{#if step === 'ask'}
		<div class="choices" role="group" aria-labelledby="{id}-line">
			<NorviqButton kind="secondary" class="min-h-11" onclick={() => go('right')}
				>{t('Yes')}</NorviqButton
			>
			<NorviqButton kind="secondary" class="min-h-11" onclick={() => go('correct')}
				>{t("No, it's …")}</NorviqButton
			>
		</div>
	{:else if step === 'correct'}
		<form
			method="POST"
			action="?/correctBalance"
			novalidate
			use:enhance={sender.submit({ settled: () => void go('saved') })}
		>
			<input type="hidden" name="goalId" value={debt.id} />
			<input type="hidden" name="shown" value={debt.balance} />
			<label class="field-label" for="{id}-balance"
				>{t('What you still owe, in %@', debt.currency)}</label
			>
			<input
				bind:this={field}
				id="{id}-balance"
				class="form-input"
				type="number"
				name="balance"
				min="0"
				step="0.01"
				inputmode="decimal"
			/>
			{#if sender.problem}
				<p class="problem" role="alert">
					{tLabel(sender.problem)}
					{#if isDateRefusal(sender.problem)}
						<a href="/goals/{debt.id}">{t('Choose a new date')}</a>
					{/if}
				</p>
			{/if}
			<div class="choices">
				<NorviqButton kind="secondary" submit class="min-h-11" aria-disabled={sender.busy}
					>{t('Save')}</NorviqButton
				>
				<button type="button" onclick={() => go('ask')}>{t('Cancel')}</button>
			</div>
		</form>
	{/if}
</li>

<style>
	li {
		padding-block: var(--space-4);
		border-bottom: 1px solid var(--hairline);
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	p:focus {
		outline: none;
	}
	strong {
		display: block;
		font-weight: 600;
	}
	form {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-3);
	}
	input {
		max-width: 12rem;
		min-height: 2.75rem;
		font-variant-numeric: tabular-nums;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-top: var(--space-3);
	}
	.choices button[type='button'] {
		min-width: 2.75rem;
		min-height: 2.75rem;
		color: var(--color-tint);
		font-weight: 600;
	}
	.choices button[type='button']:hover {
		text-decoration: underline;
	}
	.problem {
		color: var(--color-loss);
	}
	.problem a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 600;
		text-decoration: underline;
	}
</style>
