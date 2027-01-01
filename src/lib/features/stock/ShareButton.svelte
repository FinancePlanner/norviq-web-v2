<script lang="ts">
	// Shares the stock's public page: the system's share sheet where there is one,
	// else the link on the clipboard.
	import Check from '@lucide/svelte/icons/check';
	import Share from '@lucide/svelte/icons/share';
	import { SecondaryButton, shareTag } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';

	let { url, title }: { url: string; title: string } = $props();

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(timer));

	async function share() {
		try {
			if (typeof navigator.share === 'function') {
				await navigator.share({ title, url: shareTag(url, 'native') });
				return;
			}
			await navigator.clipboard.writeText(shareTag(url, 'copy'));
			copied = true;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = false), 2000);
		} catch {
			// Closed without sharing, or the clipboard is not allowed: nothing was sent.
		}
	}
</script>

<SecondaryButton
	class="stock-icon-button"
	aria-label={t('Share')}
	title={t('Share')}
	onclick={share}
>
	{#if copied}
		<Check class="size-[1.125rem]" aria-hidden="true" data-lucide="icon" />
	{:else}
		<Share class="size-[1.125rem]" aria-hidden="true" data-lucide="icon" />
	{/if}
</SecondaryButton>
<span class="sr-only" role="status">{copied ? t('Link copied. Anyone can open it.') : ''}</span>
