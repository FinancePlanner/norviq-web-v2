<script lang="ts" generics="T extends { trouble: Trouble }">
	// A part of a tab that is streamed: its place is held until it is here.
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/context.svelte.js';
	import ChartPlaceholder from '#lib/components/norviq/ChartPlaceholder.svelte';
	import type { Trouble } from '../detail.js';

	let {
		from,
		of,
		children
	}: {
		from: Promise<T> | T;
		/** The stock. The part of the same one stays while it loads again. */
		of: string;
		children: Snippet<[T]>;
	} = $props();

	let arrived = $state.raw<{ from: unknown; of: string; value: T }>();
	async function receive(asked: Promise<T>, stock: string) {
		const value = await asked;
		// That of the stock before can come after that of this one.
		if (asked === from) arrived = { from: asked, of: stock, value };
	}
	$effect(() => {
		if (from instanceof Promise) void receive(from, of);
	});
	const value = $derived.by(() => {
		if (!(from instanceof Promise)) return from;
		if (!arrived || arrived.of !== of) return null;
		// What failed makes room: it is being asked for again.
		return arrived.from === from || arrived.value.trouble === '' ? arrived.value : null;
	});
</script>

{#if value}
	{@render children(value)}
{:else}
	<div role="status">
		<span class="sr-only">{t('Loading…')}</span>
		<ChartPlaceholder />
	</div>
{/if}
