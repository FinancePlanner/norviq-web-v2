<script lang="ts">
	// Quick Q: a star button on every signed-in page (the top bar's "Ask Q" at
	// 1024px and up) opens QuickCard over the page. Mounted once, in the (app)
	// layout. The card is a chunk of its own, loaded on the first opening, so
	// pages do not carry it.
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/context.svelte.js';
	import { quickOpen } from '../quick-open.svelte.js';
	import { quickQAllowedOn } from '../quick-where.js';
	import QuickAssistantStar from './QuickAssistantStar.svelte';

	let Card = $state.raw<Component<{ opens: number }> | null>(null);
	let opens = $state(0);

	const showsButton = $derived(quickQAllowedOn(page.url.pathname));

	// The desktop top bar's "Ask Q" asks by bumping the counter. A request made
	// before this mount (another page, a guided step) must not open the card.
	let seenRequest = quickOpen.requested;
	$effect(() => {
		if (quickOpen.requested === seenRequest) return;
		seenRequest = quickOpen.requested;
		void open();
	});

	async function open() {
		opens += 1;
		if (Card) return;
		try {
			const chunks = await import('#lib/components/shell/overlay-chunks.js');
			Card = (await chunks.loadQuickCard()).default;
		} catch (err) {
			// A flaky network, or a tab left open across a deploy: full Q does the same job.
			console.warn('quick q failed to load', err);
			window.location.assign('/assistant');
		}
	}
</script>

{#if showsButton}
	<button type="button" class="quick-q-button" aria-label={t('Ask Q')} onclick={open}>
		<QuickAssistantStar />
	</button>
{/if}
<!-- Right after the button: the style below hides the button while the card is open. -->
{#if Card}<Card {opens} />{/if}

<style>
	.quick-q-button {
		position: fixed;
		z-index: 45;
		right: calc(0.75rem + env(safe-area-inset-right, 0px));
		bottom: calc(var(--app-tabbar-height) + env(safe-area-inset-bottom, 0px) + var(--float-offset));
		width: 64px;
		height: 64px;
		padding: 0;
		background: none;
		border: 0;
		cursor: pointer;
	}
	/* The card takes over: a star tip must not poke out beside it. */
	.quick-q-button:has(+ :global(dialog[open])) {
		visibility: hidden;
	}
	.quick-q-button:focus-visible {
		outline: 2px solid var(--color-tint);
		outline-offset: 2px;
		border-radius: 50%;
	}
	/* Q is the desktop top bar's "Ask Q" there. */
	@media (min-width: 1024px) {
		.quick-q-button {
			display: none;
		}
	}
</style>
