<script lang="ts">
	// One field of a form: its name on the left, its value on the right, and what belongs to it
	// below. The control is the caller's, with the given attributes on it.
	import type { Snippet } from 'svelte';

	interface Control {
		id: string;
		'aria-describedby': string | undefined;
		'aria-invalid': true | undefined;
	}
	interface Props {
		id: string;
		label: string;
		/** Behind the value, such as a currency. */
		unit?: string;
		hint?: string;
		problem?: string;
		/** The id of a text below the row that belongs to it too. */
		more?: string;
		control: Snippet<[Control]>;
	}
	let { id, label, unit = '', hint = '', problem = '', more = '', control }: Props = $props();

	const about = $derived(
		[unit && `${id}-unit`, hint && `${id}-hint`, more, problem && `${id}-problem`]
			.filter(Boolean)
			.join(' ') || undefined
	);
</script>

<div class="row">
	<div class="cell" class:wrong={problem !== ''}>
		<label for={id}>{label}</label>
		{@render control({ id, 'aria-describedby': about, 'aria-invalid': problem ? true : undefined })}
		{#if unit}<span id="{id}-unit">{unit}</span>{/if}
	</div>
	{#if hint}<p id="{id}-hint">{hint}</p>{/if}
	{#if problem}<p class="problem" id="{id}-problem" role="alert">{problem}</p>{/if}
</div>

<style>
	.cell {
		display: flex;
		align-items: center;
		min-height: 3.125rem;
		padding-inline: var(--space-4);
		border: 1px solid transparent;
		border-radius: var(--radius-control);
		background: var(--color-elevated-card);
	}
	.cell:focus-within {
		border-color: var(--color-tint);
	}
	.cell.wrong:not(:focus-within) {
		border-color: var(--color-loss);
	}
	label {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 60%;
		padding-block: var(--space-2);
	}
	span {
		padding-inline-start: var(--space-2);
		color: var(--muted-foreground);
	}
	.cell :global(:is(input, select)) {
		flex: 1 1 0;
		min-width: 0;
		height: 3rem;
		padding: 0 0 0 var(--space-4);
		border: 0;
		background-color: transparent;
		box-shadow: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: end;
		outline: none;
	}
	.cell :global(select) {
		/* Room for the arrow. */
		padding-inline-end: 1.75rem;
		background-position: right -0.25rem center;
		text-align-last: end;
		text-overflow: ellipsis;
	}
	.cell :global(option) {
		background: var(--color-elevated-card);
		color: var(--foreground);
	}
	.cell :global(input[type='number']) {
		appearance: textfield;
	}
	.cell :global(input::-webkit-inner-spin-button) {
		appearance: none;
		margin: 0;
	}
	/* Its text does not follow text-align, so the whole field goes to the right. */
	.cell :global(input[type='date']) {
		flex: 0 1 auto;
		margin-inline-start: auto;
	}
	p {
		margin: var(--space-2) var(--space-4) 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.problem {
		color: var(--color-loss);
	}
</style>
