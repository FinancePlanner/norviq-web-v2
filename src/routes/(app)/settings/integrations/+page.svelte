<script lang="ts">
	// Port of settings.IntegrationsPage (integrations.templ).
	import { enhance } from '$app/forms';
	import {
		CollapsibleSection,
		CSVImportFormatHint,
		EmptyState,
		FormErrorBanner,
		MCPStateBadge,
		NativeButton,
		PrimaryButton,
		ToastBanner,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import TelegramCard from '#lib/features/settings-admin/integrations/TelegramCard.svelte';
	import { settingsMCPAgentState } from '#lib/features/settings-admin/integrations/types.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const vm = $derived(data.vm);
	// The pairing code exists only on the action response that minted it.
	const telegram = $derived(
		form?.telegramCode ? { ...vm.telegram, ...form.telegramCode } : vm.telegram
	);

	function confirmIBKRDisconnect(e: MouseEvent) {
		if (
			!confirm(
				t(
					'Disconnect IBKR from Norviq? IBKR holdings will be removed, including CSV imports labelled IBKR.'
				)
			)
		)
			e.preventDefault();
	}
</script>

<svelte:head>
	<title>{t('Brokers and imports')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-document-page settings-integrations settings-modern-page">
	<vigil.SettingsShell
		backHref="/settings"
		backLabel={t('← Settings')}
		title={t('Brokers and imports')}
	>
		{#if vm.successMessage !== ''}
			<div class="mt-4">
				<ToastBanner message={tLabel(vm.successMessage)} />
			</div>
		{/if}
		{#if vm.errorMessage !== ''}
			<div class="mt-4">
				<FormErrorBanner message={tLabel(vm.errorMessage)} />
			</div>
		{/if}
		<section class="glass-card mcp-engine-room">
			<h2 class="text-body font-semibold">{t('AI assistants')}</h2>
			<p class="mt-0.5 text-footnote text-muted-foreground">
				{t(
					'Let Claude, Cursor, ChatGPT or another assistant use your Norviq data. Your assistant bills you for its own usage.'
				)}
			</p>
			<div class="mcp-engine-layout mt-5">
				{#if !vm.mcp.needsPro}
					<div>
						<p class="command-metric-label">{t('What they can access')}</p>
						{#if vm.mcp.scopes.length === 0}
							<ul class="mcp-status-list mt-2">
								<li>
									<span class="mcp-scope">{t('Nothing yet')}</span>
									<MCPStateBadge state="off">{t('Off')}</MCPStateBadge>
								</li>
							</ul>
						{:else}
							<ul class="mcp-status-list mt-2">
								{#each vm.mcp.scopes as scope (scope.label)}
									<li>
										<span class="mcp-scope">{tLabel(scope.label)}</span>
										<MCPStateBadge state={scope.state}>
											{#if scope.state === 'live'}{t('Active')}{:else if scope.state === 'ready'}{t(
													'On'
												)}{:else}{t('Off')}{/if}
										</MCPStateBadge>
									</li>
								{/each}
							</ul>
						{/if}
						{#if vm.mcp.lastActivity !== ''}
							<p class="mcp-last-activity mt-3">{t('Last activity %@', vm.mcp.lastActivity)}</p>
						{/if}
					</div>
				{/if}
				<div>
					<p class="command-metric-label">{t('Access tokens')}</p>
					{#if vm.mcp.needsPro}
						<p class="mt-3 text-sm text-muted-foreground">
							{t('Creating access tokens needs Pro.')}
						</p>
						<PrimaryButton href="/settings/subscription" class="mt-3 inline-block px-5"
							>{t('See plans')}</PrimaryButton
						>
					{:else if vm.mcp.empty || vm.mcp.agents.length === 0}
						<p class="mt-3 text-sm text-muted-foreground">{t('No access tokens yet.')}</p>
						<PrimaryButton href="/settings/api-access" class="mt-3 inline-block px-5"
							>{t('Create token')}</PrimaryButton
						>
					{:else}
						<vigil.DataTable class="mt-3">
							<thead>
								<tr>
									<th>{t('Token')}</th>
									<th>{t('Access')}</th>
									<th>{t('Last activity')}</th>
									<th>{t('Status')}</th>
								</tr>
							</thead>
							<tbody>
								{#each vm.mcp.agents as agent, i (i)}
									<tr>
										<td class="text-xs tabular-nums">{agent.name}</td>
										<td class="text-xs text-muted-foreground">{agent.scopes}</td>
										<td class="text-xs tabular-nums">{tLabel(agent.lastUsed)}</td>
										<td>
											<MCPStateBadge state={settingsMCPAgentState(agent)}
												>{tLabel(agent.status)}</MCPStateBadge
											>
										</td>
									</tr>
								{/each}
							</tbody>
						</vigil.DataTable>
						<PrimaryButton href="/settings/api-access" class="mt-4 inline-block px-5"
							>{t('Manage tokens')}</PrimaryButton
						>
					{/if}
				</div>
			</div>
		</section>
		<CollapsibleSection
			title={t('Broker connections')}
			desc={t('Import holdings from your broker with screenshots, a CSV export, or Q.')}
		>
			<div>
				<CSVImportFormatHint />
			</div>
			{#if vm.brokers.length === 0}
				<div class="mt-4">
					<EmptyState
						title={t('No broker connections yet')}
						description={t('Use Import from broker to add your holdings.')}
					/>
				</div>
			{:else}
				<ul class="mt-4 space-y-3">
					{#each vm.brokers as broker, i (i)}
						<li
							class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] px-4 py-3"
						>
							<div class="min-w-0 wrap-anywhere">
								<p class="font-medium">{tLabel(broker.label)}</p>
								<p class="text-xs text-muted-foreground">{broker.provider}</p>
							</div>
							<span class="settings-status-pill">{tLabel(broker.status)}</span>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="mt-6 flex flex-wrap gap-3">
				<PrimaryButton href="/onboarding/import/csv" class="px-5" fullWidth
					>{t('Import CSV')}</PrimaryButton
				>
				<a href="/onboarding/import/manual" class="btn-secondary px-5">{t('Add manually')}</a>
			</div>
		</CollapsibleSection>
		<CollapsibleSection title={t('Interactive Brokers (IBKR)')} open>
			<div
				class="rounded-lg border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] px-4 py-3 text-sm text-muted-foreground"
				role="note"
			>
				<p class="font-medium">{t('Import IBKR holdings')}</p>
				<p class="mt-1 opacity-90">
					{t(
						'Screenshot your positions in the IBKR app or Client Portal and import them from your portfolio. Statement import with full trade history is coming next.'
					)}
				</p>
				<PrimaryButton href="/portfolio/import" class="mt-3 inline-block px-5">
					{t('Import from broker')}
				</PrimaryButton>
			</div>
			{#if vm.ibkr.status === 'connected' || vm.ibkr.status === 'error'}
				<div class="mt-4 flex flex-wrap items-center gap-3">
					<span class="settings-status-pill">{tLabel(vm.ibkr.statusLabel)}</span>
					{#if vm.ibkr.displayName !== ''}
						<span class="min-w-0 text-sm wrap-anywhere text-muted-foreground"
							>{vm.ibkr.displayName}</span
						>
					{/if}
				</div>
				{#if vm.ibkr.statusDetail !== ''}
					<p class="mt-2 text-sm text-muted-foreground">{tLabel(vm.ibkr.statusDetail)}</p>
				{/if}
				<form method="POST" action="?/ibkrDisconnect" class="mt-6" use:enhance={withSpinner()}>
					<NativeButton
						type="submit"
						class="btn-secondary px-5 text-[var(--color-danger)]"
						onclick={confirmIBKRDisconnect}
					>
						{t('Disconnect')}
					</NativeButton>
				</form>
			{/if}
		</CollapsibleSection>
		<TelegramCard vm={telegram} />
	</vigil.SettingsShell>
</div>
