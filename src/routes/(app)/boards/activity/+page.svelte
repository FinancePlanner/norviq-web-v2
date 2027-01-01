<script lang="ts">
	// Port of norviq-web internal/pages/boards/boards.templ ActivityPage.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import { CheckboxField, SubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Boards activity')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-document-page boards-page">
	<vigil.ModernPageHeader
		title={t('Boards activity')}
		subtitle={t('Replies to you and upvotes on your posts.')}
	/>
	{#if data.notice}
		<p class="rounded-lg border border-[var(--color-border)] px-4 py-3 text-sm" role="status">
			{tLabel(data.notice)}
		</p>
	{/if}
	<div class="grid grid-cols-1 gap-(--card-pad) lg:grid-cols-[minmax(0,1fr)_18rem]">
		<section
			class="glass-card dash-panel divide-y divide-[var(--color-border)]"
			aria-label={t('Activity')}
		>
			{#if data.rows.length === 0}
				<p class="text-sm text-muted-foreground">
					{t('Nothing yet. Replies and upvotes on your posts show up here.')}
				</p>
			{/if}
			{#each data.rows as row, i (i)}
				<a
					href={row.link}
					class={[
						'-mx-(--card-pad) block px-(--card-pad) py-3 wrap-anywhere first:pt-0 last:pb-0 hover:bg-black/5 dark:hover:bg-white/5',
						row.unread && 'bg-[color-mix(in_srgb,var(--color-tint)_8%,transparent)]'
					]}
					data-activity-row
				>
					<p class="text-sm">
						{#if row.unread}<span class="sr-only">{t('Unread.')}</span>{/if}
						<span class="font-medium">{row.actor}</span>
						{#if row.kind === 'reply'}
							{t('replied on')}
						{:else if row.kind === 'upvote'}
							{t('upvoted')}
						{:else}
							{t('on')}
						{/if}
						<span class="font-medium">{row.title}</span>
						<span class="ml-2 text-xs text-muted-foreground">{row.age}</span>
					</p>
					{#if row.excerpt}
						<p class="mt-1 text-sm text-muted-foreground">“{row.excerpt}”</p>
					{/if}
				</a>
			{/each}
			{#if data.next}
				<div class="pt-3">
					<a class="btn-secondary px-4" href={'/boards/activity?cursor=' + data.next}
						>{t('Older')}</a
					>
				</div>
			{/if}
		</section>
		<aside>
			<section class="glass-card dash-panel">
				<h2 class="nq-panel-title">{t('Push notifications')}</h2>
				<p class="mt-1 text-xs text-muted-foreground">
					{t('Sent to the Norviq iPhone app. This list always keeps everything.')}
				</p>
				<form
					method="post"
					action="/boards/activity/settings"
					class="mt-4 space-y-3"
					use:enhance={withSpinner()}
				>
					<CheckboxField
						name="reply_push"
						value="true"
						label={t('Replies to me')}
						checked={data.replyPush}
					/>
					<CheckboxField
						name="upvote_push"
						value="true"
						label={t('Upvotes on my posts')}
						description={t('At most one push an hour per post.')}
						checked={data.upvotePush}
					/>
					<SubmitButton fullWidth>{t('Save')}</SubmitButton>
				</form>
			</section>
		</aside>
	</div>
</div>
