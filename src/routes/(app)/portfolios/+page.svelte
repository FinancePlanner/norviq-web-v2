<script lang="ts">
	// pages/portfolio/workspace.templ WorkspacePage
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import {
		Field,
		NativeInput,
		PilotFollowingBanner,
		SecondarySubmitButton,
		SelectField,
		SubmitButton,
		pilotFollowingFor,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import { amount, day, moment } from '#lib/features/portfolio/automation/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const selected = $derived(data.selected);
</script>

<svelte:head>
	<title>{t('Portfolios')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

{#snippet workspaceField(label: string, name: string, placeholder: string, type: 'text' | 'email')}
	<Field
		{name}
		label={tLabel(label)}
		{type}
		{placeholder}
		required
		class="w-full"
		wrapperClass="block text-sm"
	/>
{/snippet}

{#snippet pilotsLink()}
	<a href="/pilots" class="btn-secondary">{t('Follow a pilot')}</a>
{/snippet}

<div class="app-page-content vigil-canvas-page portfolio-workspace portfolio-modern-page">
	<vigil.ModernPageHeader
		title={t('Portfolios')}
		actions={data.pilotsEnabled ? pilotsLink : undefined}
	/>
	{#if data.notice}
		<div class="rounded-lg border border-success/25 bg-success/10 px-4 py-3 text-sm" role="status">
			{tLabel(data.notice)}
		</div>
	{/if}
	{#if data.error}
		<div class="rounded-lg border border-danger/25 bg-danger/10 px-4 py-3 text-sm" role="alert">
			{tLabel(data.error)}
		</div>
	{/if}
	<div class="vigil-command-split grid gap-4">
		<div class="vigil-command-split-main">
			<vigil.Panel titleID="portfolio-list-title">
				<vigil.PanelHeader
					id="portfolio-list-title"
					title={t('Your portfolios')}
					desc={t('Actual portfolios affect totals. Sandboxes stay separate.')}
				>
					{#snippet trailing()}
						<span class="text-sm text-muted-foreground tabular-nums"
							>{`${data.portfolios.length} / 25`}</span
						>
					{/snippet}
				</vigil.PanelHeader>
				<div class="grid gap-3 sm:grid-cols-2">
					{#each data.portfolios as item (item.id)}
						{@const active = selected?.id === item.id}
						{@const following = pilotFollowingFor(data.pilotFollows, item.id)}
						<a
							href={'/portfolios?portfolio=' + item.id}
							class={[
								'rounded-lg border p-4 transition-colors active:scale-[.99]',
								active && 'border-[var(--color-accent)] bg-[var(--color-accent)]/5',
								!active && 'border-current/10 hover:border-current/25'
							]}
						>
							<div class="flex items-start justify-between gap-3">
								<div>
									<p class="font-semibold">{item.name}</p>
									<MetaLine
										class="mt-1 text-xs text-muted-foreground capitalize"
										items={[item.purpose, item.ownership]}
									/>
								</div>
								<span class="rounded-full bg-current/5 px-2 py-1 text-xs capitalize"
									>{tLabel(item.mode)}</span
								>
							</div>
							<MetaLine
								class="mt-4 text-xs text-muted-foreground"
								items={[item.baseCurrency, item.currentUserRole]}
							/>
							{#if following}
								<p class="mt-2 text-xs font-medium text-[var(--color-tint)]">
									{t('Following %@', following.pilotName)}
								</p>
							{/if}
						</a>
					{/each}
				</div>
				{#if data.portfolios.length === 0}
					<div class="mt-4 rounded-lg border border-dashed border-current/20 p-8 text-center">
						<p class="font-medium">{t('Create your first portfolio')}</p>
						<p class="mt-2 text-sm text-muted-foreground">
							{t('Start with one personal actual portfolio.')}
						</p>
					</div>
				{/if}
			</vigil.Panel>
		</div>
		<vigil.CommandSplitAside>
			<vigil.Panel titleID="create-portfolio-title">
				<vigil.PanelHeader id="create-portfolio-title" title={t('New portfolio')} />
				<form method="post" action="?/create" class="space-y-4" use:enhance={withSpinner()}>
					{@render workspaceField(t('Portfolio name'), 'name', t('Long-term investments'), 'text')}
					<div class="grid grid-cols-2 gap-3">
						<SelectField
							name="purpose"
							label={t('Purpose')}
							required
							class="w-full"
							wrapperClass="block text-sm"
							options={[
								{ value: 'personal', label: t('Personal') },
								{ value: 'retirement', label: t('Retirement') }
							]}
						/>
						<SelectField
							name="ownership"
							label={t('Ownership')}
							required
							class="w-full"
							wrapperClass="block text-sm"
							options={[
								{ value: 'individual', label: t('Individual') },
								{ value: 'joint', label: t('Joint') }
							]}
						/>
					</div>
					<div class="grid grid-cols-2 gap-3">
						<SelectField
							name="mode"
							label={t('Mode')}
							required
							class="w-full"
							wrapperClass="block text-sm"
							options={[
								{ value: 'actual', label: t('Actual') },
								{ value: 'hypothetical', label: t('What if') }
							]}
						/>
						<Field
							name="currency"
							label={t('Currency')}
							value="USD"
							required
							class="w-full"
							wrapperClass="block text-sm"
							maxlength={3}
						/>
					</div>
					{#if !data.isPro}
						<p class="text-xs text-muted-foreground">
							{t(
								'Free includes one personal actual portfolio. Retirement, joint, and hypothetical portfolios require Pro.'
							)}
						</p>
					{/if}
					<SubmitButton class="w-full">{t('Create portfolio')}</SubmitButton>
				</form>
			</vigil.Panel>
		</vigil.CommandSplitAside>
	</div>
	{#if selected}
		{@const following = pilotFollowingFor(data.pilotFollows, selected.id)}
		<section class="glass-card">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div>
					<p class="text-footnote font-semibold text-muted-foreground">{t('Selected portfolio')}</p>
					<h2 class="mt-2 text-2xl font-semibold">{selected.name}</h2>
					<MetaLine
						class="mt-1 text-sm text-muted-foreground capitalize"
						items={[selected.purpose, selected.ownership, selected.mode]}
					/>
				</div>
				<div class="flex flex-wrap gap-2">
					<a class="btn-secondary" href={'/portfolio?portfolio=' + selected.id}
						>{t('Open holdings')}</a
					>
					<a
						class="btn-secondary"
						href={'/portfolio/import?portfolio_list_id=' + encodeURIComponent(selected.id)}
						>{t('Import from broker')}</a
					>
					<a class="btn-secondary" href={'/portfolio/rebalancing?portfolio=' + selected.id}
						>{t('Rebalancing')}</a
					>
					{#if selected.purpose === 'retirement'}
						<a class="btn-secondary" href={'/portfolio/retirement?portfolio=' + selected.id}
							>{t('Retirement plan')}</a
						>
					{/if}
					{#if selected.capabilities?.canEdit}
						<form method="post" action="?/clone" class="flex" use:enhance={withSpinner()}>
							<input type="hidden" name="id" value={selected.id} />
							<SecondarySubmitButton class="h-auto"
								>{t('Create what-if copy')}</SecondarySubmitButton
							>
						</form>
					{/if}
				</div>
			</div>
			{#if following}
				<PilotFollowingBanner vm={following} />
			{/if}
			<div class="mt-6 grid gap-4 lg:grid-cols-3">
				<div>
					<h3 class="font-semibold">{t('Cash balances')}</h3>
					<div class="mt-3 space-y-2">
						{#each data.cash as cash (cash.id)}
							<div class="rounded-lg bg-current/5 px-4 py-3">
								<div class="flex justify-between gap-3">
									<span>{cash.label}</span><strong
										>{amount(cash.balance, cash.currency, locale())}</strong
									>
								</div>
								<p class="mt-1 text-xs text-muted-foreground">
									{t('As of %@', day(cash.asOf, locale()))}
								</p>
							</div>
						{/each}
						{#if data.cash.length === 0}
							<p class="text-sm text-muted-foreground">{t('No cash balances yet.')}</p>
						{/if}
					</div>
					{#if selected.capabilities?.canEdit}
						<form method="post" action="?/cash" class="mt-4 space-y-3" use:enhance={withSpinner()}>
							<input type="hidden" name="id" value={selected.id} />
							{@render workspaceField(t('Label'), 'label', t('Broker cash'), 'text')}
							<div class="grid grid-cols-2 gap-3">
								<NativeInput
									name="currency"
									value={selected.baseCurrency}
									class="form-input"
									maxlength={3}
									aria-label={t('Cash currency')}
									required
								/>
								<NativeInput
									name="balance"
									type="number"
									class="form-input"
									step="0.01"
									placeholder="0.00"
									aria-label={t('Cash balance')}
									required
								/>
							</div>
							<SecondarySubmitButton class="w-full">{t('Add cash balance')}</SecondarySubmitButton>
						</form>
					{/if}
				</div>
				<div>
					<h3 class="font-semibold">{t('People')}</h3>
					<div class="mt-3 space-y-2">
						{#each data.members as member (member.id)}
							<div class="rounded-lg bg-current/5 px-4 py-3">
								<p class="font-medium">{member.displayName}</p>
								<MetaLine items={[member.email, member.role]} />
							</div>
						{/each}
					</div>
					{#if selected.capabilities?.canManageMembers}
						<form
							method="post"
							action="?/invite"
							class="mt-4 space-y-3"
							use:enhance={withSpinner()}
						>
							<input type="hidden" name="id" value={selected.id} />
							{@render workspaceField(
								t('Invite by verified email'),
								'email',
								'person@example.com',
								'email'
							)}
							<SecondarySubmitButton class="w-full">{t('Invite editor')}</SecondarySubmitButton>
						</form>
					{/if}
				</div>
				<div>
					<h3 class="font-semibold">{t('Pending invitations')}</h3>
					<div class="mt-3 space-y-2">
						{#each data.invitations as invite (invite.id)}
							<div class="rounded-lg bg-current/5 px-4 py-3">
								<p class="font-medium">{invite.email}</p>
								<p class="text-xs text-muted-foreground">
									{t('Expires %@', moment(invite.expiresAt, locale(), data.timezone ?? 'UTC'))}
								</p>
							</div>
						{/each}
						{#if data.invitations.length === 0}
							<p class="text-sm text-muted-foreground">{t('No pending invitations.')}</p>
						{/if}
					</div>
					{#if selected.capabilities?.canArchive}
						<form method="post" action="?/archive" class="mt-4" use:enhance={withSpinner()}>
							<input type="hidden" name="id" value={selected.id} />
							<SecondarySubmitButton class="w-full">{t('Archive portfolio')}</SecondarySubmitButton>
						</form>
					{/if}
				</div>
			</div>
		</section>
	{/if}
</div>
