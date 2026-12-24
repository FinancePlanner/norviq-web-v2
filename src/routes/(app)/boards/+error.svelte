<script lang="ts">
	// boardsFailure's rendered pages under /boards (norviq-web
	// internal/pages/boards/boards.templ NotFoundPage and BannedPage), the same
	// approach as admin/community/+error.svelte. Any other error looks like
	// (app)/+error.svelte.
	import { t } from '#lib/i18n/context.svelte.js';
	import { page } from '$app/state';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import {
		BOARDS_BANNED,
		BOARDS_NOT_FOUND
	} from '#lib/features/settings-admin/admin/boards-admin.js';

	const message = $derived(page.error?.message ?? '');
	const notFoundWhat = $derived(
		page.status === 404 && message.startsWith(BOARDS_NOT_FOUND)
			? message.slice(BOARDS_NOT_FOUND.length)
			: ''
	);
	const banned = $derived(page.status === 403 && message === BOARDS_BANNED);
</script>

<svelte:head>
	<title>{notFoundWhat ? t('Not found - Norviq') : banned ? t('Boards - Norviq') : 'Norviq'}</title>
	{#if notFoundWhat || banned}
		<meta name="robots" content="noindex" />
	{/if}
</svelte:head>

{#if notFoundWhat}
	<div class="app-page-content vigil-document-page boards-page">
		<vigil.ModernPageHeader title={t('Not found')} />
		<p class="glass-card dash-panel max-w-xl p-6 text-sm">
			{t("This page doesn't exist or was removed.")}
			<a class="underline" href="/boards">{t('All boards')}</a>
		</p>
	</div>
{:else if banned}
	<div class="app-page-content vigil-document-page boards-page">
		<vigil.ModernPageHeader title={t('Boards')} />
		<p class="glass-card dash-panel max-w-xl p-6 text-sm">
			{t(
				'Your access to Norviq Boards has been removed. The rest of Norviq works as usual. If you think this is a mistake, write to us from Settings → Feedback.'
			)}
		</p>
	</div>
{:else}
	<div class="app-page-content mx-auto max-w-xl py-16 text-center">
		<p class="text-5xl font-bold">{page.status}</p>
		<p class="mt-3 text-muted-foreground">{page.error?.message}</p>
		<a href="/dashboard" class="btn-primary mt-6 inline-flex">{t('Back to dashboard')}</a>
	</div>
{/if}
