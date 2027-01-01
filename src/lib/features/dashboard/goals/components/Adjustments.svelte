<script lang="ts">
	// What could bring a goal closer. Accepting one only prepares a draft.
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { createSender } from '../sender.svelte.js';
	import type { PlanningGoalSuggestion } from '../types.js';

	interface Props {
		/** Null when they could not be loaded. */
		suggestions: PlanningGoalSuggestion[] | null;
		/** The list is from before: it could not be loaded again. */
		old: boolean;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
	}
	let { suggestions, old, onanswer }: Props = $props();

	const sender = createSender((answer) => onanswer(answer));
	let alert: HTMLElement | undefined = $state();
	const send = sender.submit({
		// The adjustment and its button can be gone.
		refused: () => void tick().then(() => alert?.focus())
	});
</script>

<vigil.Section title={t('Adjustment options')}>
	<p>{t('Accepting prepares a draft. It never changes a budget or places trades.')}</p>
	{#if sender.problem}
		<p class="problem" role="alert" tabindex="-1" bind:this={alert}>{tLabel(sender.problem)}</p>
	{/if}
	{#if !suggestions}
		<p>{t('The options could not be loaded.')}</p>
	{:else if suggestions.length === 0}
		<p>{t('No adjustment is needed right now.')}</p>
	{:else}
		<ul>
			{#each suggestions as suggestion (suggestion.id)}
				{@const title = tLabel(suggestion.title)}
				<li>
					<div>
						<strong>{title}</strong>
						<p>{tLabel(suggestion.explanation)}</p>
					</div>
					<form method="POST" action="?/accept" use:enhance={send}>
						<input type="hidden" name="suggestionId" value={suggestion.id} />
						<NorviqButton
							kind="secondary"
							submit
							class="min-h-11"
							aria-label="{t('Prepare review draft')}: {title}"
							aria-disabled={sender.busy}>{t('Prepare review draft')}</NorviqButton
						>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	{#if suggestions && old}
		<p>{t('This list is from before. It may lack your last change.')}</p>
	{/if}
</vigil.Section>

<style>
	p {
		max-width: 65ch;
		margin: var(--space-1) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.problem {
		margin-top: var(--space-3);
		color: var(--color-loss);
		font-size: var(--text-subhead);
	}
	.problem:focus {
		outline: none;
	}
	ul {
		margin: var(--space-2) 0 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3) var(--space-6);
		padding-block: var(--space-4);
		border-bottom: 1px solid var(--hairline);
	}
	li div {
		flex: 1 1 18rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	strong {
		font-size: var(--text-subhead);
		font-weight: 600;
	}
</style>
