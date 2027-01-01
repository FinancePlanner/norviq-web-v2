<script lang="ts">
	// One screen of the onboarding: Back, how far it is, the heading, then what it asks.
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { t } from '#lib/i18n/context.svelte.js';

	interface Props {
		title: string;
		lead?: string;
		/** 1 to 4. Without it there is no bar, and without a way back either it is the opening screen. */
		part?: number;
		/** Where Back leads. */
		back?: string;
		/** The id of a form that Back sends instead, with what was typed. */
		backForm?: string;
		/** Above the heading. */
		picture?: Snippet;
		/** Gets the id of the heading, to name a group of answers with. */
		children: Snippet<[string]>;
	}
	let { title, lead, part, back, backForm, picture, children }: Props = $props();

	const PARTS = 4;
	const id = $props.id();
	let heading: HTMLElement;
	const goesBack = $derived(!!(back || backForm));
	const opening = $derived(part === undefined && !goesBack);

	afterNavigate(({ type }) => {
		if (type !== 'enter') heading.focus();
	});
</script>

{#snippet arrow()}<ChevronLeft class="size-5" aria-hidden="true" />{/snippet}

<div class="frame" class:opening>
	{#if !opening}
		<div class="top" class:goes-back={goesBack}>
			{#if back}
				<a href={back} aria-label={t('Back')}>{@render arrow()}</a>
			{:else if backForm}
				<button form={backForm} aria-label={t('Back')}>{@render arrow()}</button>
			{/if}
			{#if part !== undefined}
				<div
					class="bar"
					role="progressbar"
					aria-label={t('Setup progress')}
					aria-valuemin={1}
					aria-valuemax={PARTS}
					aria-valuenow={part}
					aria-valuetext={t('Step %@ of %@', part, PARTS)}
				>
					{#each { length: PARTS }, i}<span class:reached={i < part}></span>{/each}
				</div>
			{/if}
		</div>
	{/if}
	{@render picture?.()}
	<div>
		<h1 {id} tabindex="-1" bind:this={heading}>{title}</h1>
		{#if lead}<p>{lead}</p>{/if}
	</div>
	{@render children(id)}
</div>

<style>
	.frame {
		display: grid;
		gap: 1.25rem;
		max-width: 36rem;
		margin-inline: auto;
		padding-bottom: var(--space-8);
	}
	.frame > :global(*) {
		min-width: 0;
	}
	.top {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
	}
	/* The bar is as far from the right edge as from the left one. */
	.goes-back {
		padding-inline-end: 2.5rem;
	}
	.top > :is(a, button) {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		margin-inline: -0.75rem var(--space-2);
		color: var(--color-tint);
	}
	.bar {
		display: flex;
		flex: 1;
		gap: 0.375rem;
	}
	.bar span {
		flex: 1;
		height: 0.25rem;
		border-radius: 0.125rem;
		background: color-mix(in srgb, var(--foreground) 12%, transparent);
	}
	.bar .reached {
		background: var(--foreground);
	}
	h1 {
		margin: 0;
		font-size: 1.75rem;
		font-weight: 600;
		line-height: 2.125rem;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	h1:focus {
		outline: none;
	}
	p {
		margin: var(--space-2) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
	}
	.opening {
		padding-top: var(--space-4);
		text-align: center;
	}
	.opening h1 {
		font-size: var(--text-title1);
		line-height: var(--text-title1--line-height);
	}
	.opening p {
		margin-top: var(--space-3);
		font-size: var(--text-body);
		line-height: 1.5rem;
		text-wrap: pretty;
	}
</style>
