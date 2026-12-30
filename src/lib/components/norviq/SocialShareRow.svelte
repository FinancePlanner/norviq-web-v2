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
	let done = $state<{ file: File; how: 'copied' | 'downloaded' | 'linked' | 'refused' }>();
	/** What a click could not open or copy by itself, to be opened by hand. */
	let byHand = $state<{ name: string; href: string }>();

	async function take() {
		byHand = undefined;
		const copied = await copyImage(file);
		if (!copied) downloadFile(file);
		done = { file, how: copied ? 'copied' : 'downloaded' };
	}

	async function copyLink() {
		byHand = undefined;
		try {
			await navigator.clipboard.writeText(siteURL(path));
			done = { file, how: 'linked' };
		} catch {
			done = { file, how: 'refused' };
			byHand = { name: siteURL(path), href: siteURL(path) };
		}
	}

	async function post(name: string, href: string) {
		// First the image: a page in the background may not write to the clipboard.
		await take();
		// Safari may block a window that opens after waiting, and does not say so.
		byHand = { name: t('Open %@', name), href };
		window.open(href, '_blank', 'noopener');
	}
</script>

<div role="group" aria-label={t('Post it')}>
	<p class="text-sm font-semibold">{t('Post it')}</p>
	<div class="mt-2 flex flex-wrap gap-2">
		{#each links as { name, href } (name)}
			<NativeButton class={cls} aria-label={t('Share on %@', name)} onclick={() => post(name, href)}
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
		{:else if done.how === 'refused'}
			{t("Couldn't copy the link:")}
		{:else}
			{t('Image downloaded. Attach it to your post.')}
		{/if}
		{#if byHand && done?.file === file}
			<a
				href={byHand.href}
				target="_blank"
				rel="noopener"
				class="break-all underline underline-offset-4 hover:text-foreground">{byHand.name}</a
			>
		{/if}
	</p>
</div>
