<script lang="ts">
	// Puts the stock on the watchlist. The page does not know whether it is there
	// already; adding it again changes nothing.
	import Star from '@lucide/svelte/icons/star';
	import { enhance } from '$app/forms';
	import { SecondaryButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';

	let { symbol }: { symbol: string } = $props();

	let status = $state<'idle' | 'adding' | 'added' | 'failed'>('idle');
</script>

{#if status === 'added'}
	<p class="text-footnote text-muted-foreground" role="status">{t('Added to watchlist')}</p>
{:else}
	{#if status === 'failed'}
		<p class="text-footnote" role="alert">{t('Failed to add symbol')}</p>
	{/if}
	<form
		method="POST"
		action="/portfolio/watchlist?/add"
		use:enhance={() => {
			status = 'adding';
			return ({ result }) => {
				status = result.type === 'success' ? 'added' : 'failed';
			};
		}}
	>
		<input type="hidden" name="symbol" value={symbol} />
		<SecondaryButton type="submit" class="stock-button" disabled={status === 'adding'}>
			<Star class="size-4" aria-hidden="true" data-lucide="icon" />
			{t('Watch stock')}
		</SecondaryButton>
	</form>
{/if}
