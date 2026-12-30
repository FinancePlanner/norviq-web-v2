<script lang="ts">
	// Posting an image from a computer. A web address can open a network's
	// composer with a text but cannot attach a file, so the image is copied
	// first, for the reader to paste.
	import { t } from '#lib/i18n/context.svelte.js';
	import NativeButton from './NativeButton.svelte';
	import { copyImage, downloadFile } from './share-image.js';
	import { composerLinks, siteURL } from './share-links.js';

	/** `path` is the page the post links to. */
	let { file, text, path }: { file: File; text: string; path: string } = $props();

	const links = $derived(composerLinks(text, path));
	const cls = 'btn-secondary min-h-11 px-4 text-sm';
	let done = $state<{ file: File; how: 'copied' | 'downloaded' | 'linked' }>();

	async function take() {
		const copied = await copyImage(file);
		if (!copied) downloadFile(file);
		done = { file, how: copied ? 'copied' : 'downloaded' };
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(siteURL(path));
			done = { file, how: 'linked' };
		} catch {
			// Refused: the link stays in reach on the page itself.
			window.open(path, '_blank', 'noopener');
		}
	}

	async function post(href: string) {
		// First the image: a page in the background may not write to the clipboard.
		await take();
		window.open(href, '_blank', 'noopener');
	}
</script>

<div role="group" aria-label={t('Post it')}>
	<p class="text-sm font-semibold">{t('Post it')}</p>
	<div class="mt-2 flex flex-wrap gap-2">
		{#each links as { name, href } (name)}
			<NativeButton class={cls} aria-label={t('Share on %@', name)} onclick={() => post(href)}
				>{name}</NativeButton
			>
		{/each}
		<NativeButton class={cls} onclick={take}>{t('Copy image')}</NativeButton>
		<NativeButton class={cls} onclick={copyLink}>{t('Copy link')}</NativeButton>
	</div>
	<p class="mt-2 text-sm text-muted-foreground" aria-live="polite">
		{#if done?.file !== file}
			{t('The image is copied for you. Paste it into the post.')}
		{:else if done.how === 'copied'}
			{t('Image copied. Paste it into your post.')}
		{:else if done.how === 'linked'}
			{t('Link copied. Anyone can open it.')}
		{:else}
			{t('Image downloaded. Attach it to your post.')}
		{/if}
	</p>
</div>
