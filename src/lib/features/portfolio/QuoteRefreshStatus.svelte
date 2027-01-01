<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';

	// pages/portfolio/quote_refresh.templ QuoteRefreshStatus: empty and hidden
	// until the first poll lands, then "Updated 15:04:05".
	let {
		id,
		updatedAt = '',
		stale = false
	}: {
		id: string;
		updatedAt?: string;
		/** The last refresh failed: say so, with the time of what is on screen. */
		stale?: boolean;
	} = $props();

	// Screen readers hear the change to and from "not refreshing" only, not the
	// time of every poll.
	let wasStale = $state(false);
	$effect(() => {
		if (stale) wasStale = true;
	});
</script>

<p
	{id}
	class={['text-xs', stale ? 'text-[var(--color-warning)]' : 'text-muted-foreground']}
	hidden={updatedAt === ''}
>
	{#if updatedAt !== ''}{stale
			? t('Not refreshing: figures from %@', updatedAt)
			: t('Updated %@', updatedAt)}{/if}
</p>
<span class="sr-only" role="status">
	{#if stale}{t('Not refreshing: figures from %@', updatedAt)}{:else if wasStale}{t(
			'Refreshing again'
		)}{/if}
</span>
