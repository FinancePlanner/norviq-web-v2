<script lang="ts">
	// Shares a Markets card as the image the backend draws: the OS share sheet
	// where the browser can share files, else a download.
	import Share2 from '@lucide/svelte/icons/share-2';
	import { SecondaryButton } from '#lib/components/norviq/index.js';
	import { shareImage } from '#lib/components/norviq/share-image.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { marketShareURL, type MarketShareCard } from './share.js';

	/** `title` is the card's name, already in the page's language. */
	let { card, title }: { card: MarketShareCard; title: string } = $props();

	let sharing = $state(false);
	let failed = $state(false);

	async function share() {
		if (sharing) return;
		sharing = true;
		failed = false;
		const result = await shareImage({
			url: marketShareURL(card, locale()),
			fileName: `norviq-${card}.png`,
			text: `${title} · Norviq`
		});
		failed = result === 'failed';
		sharing = false;
	}
</script>

<div class="flex flex-col items-end gap-1">
	<SecondaryButton
		onclick={share}
		disabled={sharing}
		aria-busy={sharing}
		aria-label={`${t('Share image')}: ${title}`}
		data-market-share={card}
	>
		<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
		{t('Share')}
	</SecondaryButton>
	<p class="max-w-32 text-right text-xs text-muted-foreground empty:hidden" role="status">
		{#if failed}{t("Couldn't make the share card. Try again.")}{/if}
	</p>
</div>
