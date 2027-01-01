<script lang="ts">
	// groups.templ DiscoverPage.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { EmptyState, Field, SubmitButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import GroupTile from '#lib/features/social/groups/GroupTile.svelte';
	import GroupsMeta from '#lib/features/social/groups/GroupsMeta.svelte';
	import Notices from '#lib/features/social/groups/Notices.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<GroupsMeta title={t('Discover groups - Norviq')} />
<div class="app-page-content vigil-canvas-page groups-discover-page">
	<vigil.ModernPageHeader
		title={t('Discover groups')}
		subtitle={t('Public groups anyone can join. Search a name, or $AAPL for a ticker.')}
	/>
	<Notices error={tLabel(data.error)} />
	<form
		method="get"
		action="/groups/discover"
		class="flex flex-col gap-3 sm:flex-row sm:items-end"
		role="search"
	>
		<Field
			name="q"
			label={t('Search')}
			value={data.query}
			placeholder={t('Dividends or $NVDA')}
			wrapperClass="flex-1"
		/>
		<SubmitButton class="h-[42px] px-5">{t('Search')}</SubmitButton>
	</form>
	{#if data.results.length === 0}
		{#if data.query}
			<EmptyState
				title={t('No public groups match')}
				description={t('Try another name or ticker, or start the group yourself.')}
				actionLabel={t('Create a group')}
				actionHref="/groups/new"
			/>
		{:else}
			<EmptyState
				title={t('No public groups yet')}
				description={t('Public groups show up here. Start one for a stock you follow.')}
				actionLabel={t('Create a group')}
				actionHref="/groups/new"
			/>
		{/if}
	{:else}
		<section
			class="glass-card dash-panel divide-y divide-[var(--color-border)]"
			aria-label={t('Public groups')}
		>
			{#each data.results as group (group.id)}
				<div class="flex items-center gap-3 py-3 first:pt-0 last:pb-0" data-discover-row>
					<GroupTile {group} size="size-11 text-xl" />
					<div class="min-w-0 flex-1">
						<p class="truncate font-semibold">
							{group.name}
							{#if group.ticker}
								<span class="groups-ticker-chip ml-1">{'$' + group.ticker}</span>
							{/if}
						</p>
						<p class="mt-0.5 truncate text-sm text-muted-foreground">
							{t('%@ members', group.members)}{group.description ? `. ${group.description}` : ''}
						</p>
					</div>
					{#if group.member}
						<a href={group.href} class="btn-secondary px-4">{t('Open')}</a>
					{:else}
						<form method="post" action={'/groups/' + group.id + '/join'}>
							<SubmitButton class="px-5">{t('Join')}</SubmitButton>
						</form>
					{/if}
				</div>
			{/each}
		</section>
		{#if data.next}
			<div>
				<a
					class="btn-secondary px-4"
					href={'/groups/discover?q=' + data.query + '&cursor=' + data.next}>{t('More')}</a
				>
			</div>
		{/if}
	{/if}
</div>
