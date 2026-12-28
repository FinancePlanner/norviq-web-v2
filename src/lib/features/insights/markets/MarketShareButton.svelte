<script lang="ts">
	// Shares a Markets card as the image the backend draws: the OS share sheet
	// where the browser can share files, else a download.
	import Share2 from '@lucide/svelte/icons/share-2';
	import { SecondaryButton } from '#lib/components/norviq/index.js';
	import { fetchImage, shareFile } from '#lib/components/norviq/share-image.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { marketShareURL, type MarketShareCard } from './share.js';

	/** `title` is the card's name, already in the page's language. */
	let { card, title }: { card: MarketShareCard; title: string } = $props();

	let sharing = $state(false);
	let outcome = $state<'' | 'failed' | 'late'>('');
	/** An image that came too late for its tap, shared on the next one. */
	let held: File | null = null;

	async function share() {
		if (sharing) return;
		sharing = true;
		outcome = '';
		const file = held ?? (await fetchImage(marketShareURL(card, locale()), `norviq-${card}.png`));
		const result = file ? await shareFile(file, `${title} · Norviq`, !held) : 'failed';
		held = result === 'late' ? file : null;
		if (result === 'failed' || result === 'late') outcome = result;
		sharing = false;
	}
</script>

<div class="flex shrink-0 flex-col items-end">
	<SecondaryButton
		onclick={share}
		aria-disabled={sharing}
		aria-busy={sharing}
		aria-label={`${t('Share image')}: ${title}`}
		data-market-share={card}
	>
		<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
		{t('Share')}
	</SecondaryButton>
	<!-- Always there, so a screen reader hears the text arrive. -->
	<p class="max-w-32 text-right text-xs text-muted-foreground" role="status">
		{#if outcome === 'failed'}{t("Couldn't get the image. Try again in a minute.")}
		{:else if outcome === 'late'}{t('The image is ready. Tap Share again.')}{/if}
	</p>
</div>
