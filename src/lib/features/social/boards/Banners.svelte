<script lang="ts">
	// boards.templ banners(viewer, notice, errorText).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { Viewer } from './boards.js';

	let {
		viewer,
		notice = '',
		errorText = ''
	}: { viewer: Viewer; notice?: string; errorText?: string } = $props();
</script>

{#if notice}
	<p class="mb-4 rounded-lg border border-[var(--color-border)] px-4 py-3 text-sm" role="status">
		{tLabel(notice)}
	</p>
{/if}
{#if errorText}
	<p
		class="mb-4 rounded-lg border border-[var(--color-danger)] px-4 py-3 text-sm text-[var(--color-danger)]"
		role="alert"
	>
		{tLabel(errorText)}
	</p>
{/if}
{#if viewer.mutedUntil}
	<p class="mb-4 rounded-lg border border-[var(--color-border)] px-4 py-3 text-sm" role="note">
		{t("You're muted %@. You can still read, report and block.", viewer.mutedUntil)}
	</p>
{:else if viewer.needsUsername}
	<p class="mb-4 rounded-lg border border-[var(--color-border)] px-4 py-3 text-sm" role="note">
		{t('Pick a username in')} <a class="underline" href="/settings/profile">{t('Edit Profile')}</a>
		{t('to post.')}
	</p>
{:else if viewer.needsSetup}
	<p class="mb-4 rounded-lg border border-[var(--color-border)] px-4 py-3 text-sm" role="note">
		<a class="underline" href="/boards/guidelines">{t('Read the community guidelines')}</a>
		{t('to start posting.')}
	</p>
{/if}
