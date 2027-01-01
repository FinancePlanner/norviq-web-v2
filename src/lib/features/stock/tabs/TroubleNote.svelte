<script lang="ts">
	// In the place of a part that has nothing to show: why, and a way to ask again.
	import { onMount, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { t } from '#lib/i18n/context.svelte.js';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';
	import type { Trouble } from '../detail.js';
	import { around, getLater, said, stay, tell } from './again.svelte.js';

	let {
		trouble,
		text = trouble === 'refused'
			? t('This is part of Norviq Pro, and your plan could not be confirmed.')
			: t('This part did not load.')
	}: { trouble: Exclude<Trouble, ''>; text?: string } = $props();

	/** The part this is in, when it comes later than the page. */
	const later = getLater();
	let note: HTMLElement;
	let gone = false;
	onMount(() => {
		const place = around(note);
		return () => {
			gone = true;
			if (asking) void stay(place);
		};
	});

	let asking = $state(false);
	async function again() {
		if (asking) return;
		asking = true;
		said.text = '';
		const place = around(note);
		if (later) later.place = place;
		try {
			await invalidateAll();
		} finally {
			asking = false;
			await tick();
			// A part that is on its way again tells of itself.
			if (!later || !gone) {
				if (later) later.place = undefined;
				void tell(place);
			}
		}
	}
</script>

<div class="glass-card p-5 md:p-6" bind:this={note}>
	<p class="text-sm" data-trouble>{text}</p>
	<SecondaryButton
		class="mt-4 w-auto px-5 aria-disabled:opacity-50"
		onclick={again}
		aria-disabled={asking}>{t('Try again')}</SecondaryButton
	>
</div>
