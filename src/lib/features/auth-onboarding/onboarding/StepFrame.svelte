<script lang="ts">
	// One screen of the onboarding: Back, how far it is, the heading, then what it asks.
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { t } from '#lib/i18n/context.svelte.js';

	interface Props {
		title: string;
		lead: string;
		/** 1 to 4. The opening screen has none: it has no bar and is centred. */
		part?: number;
		back?: string;
		/** Above the heading. */
		picture?: Snippet;
		/** Gets the id of the heading, to name a group of answers with. */
		children: Snippet<[string]>;
	}
	let { title, lead, part, back, picture, children }: Props = $props();

	const PARTS = 4;
	const id = $props.id();
	let heading: HTMLElement;

	afterNavigate(({ type }) => {
		if (type !== 'enter') heading.focus();
	});
</script>

<div class="frame" class:opening={part === undefined}>
	{#if part !== undefined}
		<div class="top">
			{#if back}
				<a href={back} aria-label={t('Back')}>
					<ChevronLeft class="size-5" aria-hidden="true" />
				</a>
			{/if}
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
		</div>
	{/if}
	{@render picture?.()}
	<div>
		<h1 {id} tabindex="-1" bind:this={heading}>{title}</h1>
		<p>{lead}</p>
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
		/* The bar is as far from the right edge as from the left one. */
		padding-inline-end: 2.5rem;
	}
	a {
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
