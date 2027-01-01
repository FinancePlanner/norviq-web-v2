<script lang="ts">
	// The one control of a section's title: a link, or a button that opens a form.
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	let {
		href,
		children,
		...rest
	}: { href?: string; children: Snippet } & Omit<HTMLAnchorAttributes, 'href' | 'children'> &
		Omit<HTMLButtonAttributes, 'children'> = $props();
</script>

{#if href}
	<a {href} class="head-action" {...rest}>{@render children()}</a>
{:else}
	<button type="button" class="head-action" {...rest}>{@render children()}</button>
{/if}

<style>
	/* A full touch height that does not push the title apart from its content. */
	.head-action {
		display: inline-flex;
		min-height: 2.75rem;
		align-items: center;
		gap: var(--space-2);
		margin-block: -0.75rem;
		font-size: var(--label-size);
		font-weight: 600;
		text-align: right;
		color: var(--foreground);
		cursor: pointer;
	}
	a.head-action {
		color: var(--color-tint);
	}
	@media (max-width: 359px) {
		.head-action {
			max-width: 9.75rem;
			/* Two lines fill the touch height: keep them off the row below. */
			margin-bottom: -0.25rem;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: 0 var(--space-2);
		}
	}
	.head-action:hover {
		text-decoration: underline;
	}
</style>
