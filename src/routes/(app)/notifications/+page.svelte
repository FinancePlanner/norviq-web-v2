<script lang="ts">
	// automation.InboxPage(vm) — norviq-web internal/pages/automation/page.templ.
	// Both forms are plain posts in Go (no hx-*), so they stay native here.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { EmptyState, SecondaryButton, SubmitButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
</script>

<svelte:head>
	<title>{t('Notifications')} - Norviq</title>
	<!-- portfolio.MetaTags() -->
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

<div class="app-page-content vigil-deck-page automation-modern-page space-y-6">
	<vigil.ModernPageHeader
		title={t('Notification inbox')}
		subtitle={t('%@ unread', vm.page.unreadCount)}
	>
		{#snippet actions()}
			<form method="post" action="/notifications/read-all">
				<SubmitButton>{t('Mark all read')}</SubmitButton>
			</form>
		{/snippet}
	</vigil.ModernPageHeader>
	{#if vm.error}
		<div class="rounded-xl border border-danger p-4" role="alert">{tLabel(vm.error)}</div>
	{/if}
	<div class="space-y-3">
		{#each vm.items as row (row.item.id)}
			<article class="glass-card p-4">
				<div class="flex items-start justify-between gap-4">
					<div>
						<p class="text-footnote font-semibold text-muted-foreground">{tLabel(row.item.kind)}</p>
						<h2 class="font-semibold">{tLabel(row.item.title)}</h2>
						<p class="mt-1 text-sm text-muted-foreground">{tLabel(row.item.body)}</p>
						{#if row.webLink}
							<a class="mt-2 inline-block text-sm underline" href={row.webLink}>{t('Review')}</a>
						{/if}
					</div>
					{#if row.item.readAt == null}
						<form method="post" action={'/notifications/' + row.item.id + '/read'}>
							<SubmitButton>{t('Mark read')}</SubmitButton>
						</form>
					{/if}
				</div>
			</article>
		{/each}
		{#if (vm.page.items ?? []).length === 0}
			<EmptyState
				title={t('No notifications')}
				description={t(
					'Price, budget, earnings, tax, screen, and rebalance alerts will appear here.'
				)}
				actionLabel={t('Open portfolio')}
				actionHref="/portfolio"
			/>
		{/if}
	</div>
	{#if vm.nextURL}
		<div><SecondaryButton href={vm.nextURL}>{t('Load older notifications')}</SecondaryButton></div>
	{/if}
</div>
