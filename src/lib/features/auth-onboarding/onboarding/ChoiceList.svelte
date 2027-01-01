<script lang="ts">
	// The answers to one question, as rows. The controls are the browser's own and CSS draws what is
	// chosen, so it also works without JavaScript. They only get a default: what someone chooses
	// before the page is hydrated stays.
	interface Props {
		name: string;
		options: { value: string; label: string; hint?: string }[];
		/** Filled in. */
		chosen?: string;
		multiple?: boolean;
		/** The id of the question. */
		labelledby: string;
		problem?: string;
	}
	let { name, options, chosen = '', multiple = false, labelledby, problem = '' }: Props = $props();

	const id = $props.id();
	let changed = $state(false);
	const shown = $derived(changed ? '' : problem);
</script>

<fieldset
	role={multiple ? undefined : 'radiogroup'}
	aria-labelledby={labelledby}
	aria-describedby={shown ? `${id}-problem` : undefined}
	aria-invalid={shown ? true : undefined}
	onchange={() => (changed = true)}
>
	{#each options as { value, label, hint } (value)}
		<label>
			<input
				type={multiple ? 'checkbox' : 'radio'}
				{name}
				{value}
				defaultChecked={value === chosen}
				aria-labelledby="{id}-{value}"
				aria-describedby={hint ? `${id}-${value}-hint` : undefined}
			/>
			<span>
				<strong id="{id}-{value}">{label}</strong>
				{#if hint}<small id="{id}-{value}-hint">{hint}</small>{/if}
			</span>
		</label>
	{/each}
	{#if shown}<p id="{id}-problem" role="alert">{shown}</p>{/if}
</fieldset>

<style>
	fieldset {
		display: grid;
		gap: 0.625rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	label {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		min-height: 3.5rem;
		padding: var(--space-3) var(--space-4);
		border: 1.5px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--color-card-bg);
		cursor: pointer;
	}
	label:hover {
		border-color: var(--color-border-control);
	}
	label:has(:checked) {
		border-color: var(--color-tint);
		background: color-mix(in srgb, var(--color-gold) 20%, var(--color-card-bg));
	}
	:global(html.dark) label:has(:checked) {
		background: color-mix(in srgb, var(--color-gold) 8%, var(--color-card-bg));
	}
	label:has(:focus-visible) {
		outline: 2px solid var(--color-tint);
		outline-offset: 2px;
	}
	input {
		flex: none;
		width: 1.375rem;
		height: 1.375rem;
		margin: 0;
		border: 1.5px solid var(--color-border-control);
		background: var(--color-card-bg);
		box-shadow: none;
		appearance: none;
		cursor: inherit;
	}
	[type='radio'] {
		border-radius: 50%;
	}
	[type='checkbox'] {
		border-radius: 0.375rem;
	}
	/* The dot is what the border leaves open. */
	input:checked {
		border: 0.4375rem solid var(--color-tint);
		background: var(--color-card-bg);
	}
	input:focus {
		outline: none;
		box-shadow: none;
	}
	span {
		min-width: 0;
	}
	strong,
	small {
		display: block;
	}
	strong {
		font-size: var(--text-body);
		font-weight: 600;
		line-height: var(--text-body--line-height);
	}
	small {
		margin-top: 0.125rem;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
	}
	p {
		margin: 0;
		color: var(--color-loss);
		font-size: var(--text-subhead);
	}
</style>
