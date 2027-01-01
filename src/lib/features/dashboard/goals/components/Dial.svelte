<script lang="ts">
	// One slider with its value in words, and a gold mark where it alone is enough.
	import { t } from '#lib/i18n/context.svelte.js';
	import { markAt, type DialRange } from '../plan-state.js';

	interface Props {
		label: string;
		range: DialRange;
		value: number;
		/** The value as it is read. */
		text: string;
		/** On the scale of the range. */
		mark: number | null;
		hint: string;
		/** The hint is about older figures: it keeps its room and is not shown. */
		stale?: boolean;
		/** This value cannot change yet, the hint says why. */
		blocked?: boolean;
		/** Nothing can change for a moment. */
		disabled?: boolean;
		onchange: (value: number) => void;
	}
	let {
		label,
		range,
		value,
		text,
		mark,
		hint,
		stale = false,
		blocked = false,
		disabled = false,
		onchange
	}: Props = $props();

	const id = $props.id();
	let input: HTMLInputElement;

	const at = $derived(markAt(range, mark));

	function useMark() {
		if (mark !== null) onchange(mark);
		// The button goes away.
		input.focus();
	}
</script>

<div class="dial">
	<div class="line">
		<label for={id}>{label}</label>
		<strong>{text}</strong>
	</div>
	<div class="slider">
		{#if at !== null}
			<div class="mark" style:--at={at} aria-hidden="true"></div>
		{/if}
		<!-- The limits come before the value: the browser keeps the value between them. -->
		<input
			bind:this={input}
			{id}
			type="range"
			min={range.min}
			max={range.max}
			step={range.step}
			{value}
			disabled={blocked || disabled}
			aria-valuetext={text}
			aria-describedby={stale ? undefined : `${id}-hint`}
			oninput={(event) => onchange(event.currentTarget.valueAsNumber)}
		/>
	</div>
	<div class="line" class:stale>
		<p id="{id}-hint">{hint}</p>
		{#if at !== null && mark !== value && !blocked}
			<button type="button" aria-label="{t('Use this')}: {label}" {disabled} onclick={useMark}
				>{t('Use this')}</button
			>
		{/if}
	</div>
</div>

<style>
	.dial {
		--thumb: 1.625rem;
		min-width: 0;
	}
	.line {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}
	label {
		min-width: 0;
		overflow-wrap: anywhere;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
	}
	strong {
		font-size: var(--text-title3);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.slider {
		position: relative;
	}
	/* The middle of the thumb never reaches the ends of the input. */
	.mark {
		position: absolute;
		inset-block: 0.5rem;
		inset-inline-start: calc(var(--thumb) / 2 + var(--at) * (100% - var(--thumb)));
		width: 2px;
		translate: -50%;
		background: var(--color-tint);
		pointer-events: none;
	}
	input {
		appearance: none;
		position: relative;
		display: block;
		width: 100%;
		height: 2.75rem;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}
	/* One rule for each browser: an unknown selector would drop a shared one. */
	input::-webkit-slider-runnable-track {
		height: 0.25rem;
		border-radius: 0.125rem;
		background: var(--color-border-control);
	}
	input::-moz-range-track {
		height: 0.25rem;
		border-radius: 0.125rem;
		background: var(--color-border-control);
	}
	input::-webkit-slider-thumb {
		appearance: none;
		width: var(--thumb);
		height: var(--thumb);
		margin-top: calc((0.25rem - var(--thumb)) / 2);
		border: 0.1875rem solid var(--color-page-bg);
		border-radius: 50%;
		background: var(--foreground);
	}
	input::-moz-range-thumb {
		box-sizing: border-box;
		width: var(--thumb);
		height: var(--thumb);
		border: 0.1875rem solid var(--color-page-bg);
		border-radius: 50%;
		background: var(--foreground);
	}
	input:disabled {
		cursor: not-allowed;
	}
	input:disabled::-webkit-slider-thumb {
		background: var(--color-disabled);
	}
	input:disabled::-moz-range-thumb {
		background: var(--color-disabled);
	}
	/* As high as the button, so that nothing moves when it goes. */
	.line:last-child {
		align-items: center;
		min-height: 2.75rem;
	}
	p {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		line-height: 1.4;
	}
	button {
		flex-shrink: 0;
		min-width: 2.75rem;
		min-height: 2.75rem;
		color: var(--color-tint);
		font-size: var(--text-footnote);
		font-weight: 600;
	}
	button:hover {
		text-decoration: underline;
	}
	button:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}
	.stale {
		visibility: hidden;
	}
</style>
