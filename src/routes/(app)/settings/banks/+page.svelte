<script lang="ts">
	// Port of settings.BanksPage (banks.templ).
	import { t as tr, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import {
		CollapsibleSection,
		EmptyState,
		NativeButton,
		PrimaryButton,
		SelectField,
		SubmitButton,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { BankLink } from '#lib/features/settings-admin/banks/bank-link.svelte.js';
	import EuropeanBankPicker from '#lib/features/settings-admin/banks/EuropeanBankPicker.svelte';
	import { pillarSelectOptions } from '#lib/features/settings-admin/banks/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	const bankLink = new BankLink();

	function confirmDisconnect(e: MouseEvent) {
		if (!confirm(tr('Disconnect this bank? Transactions awaiting review are removed.')))
			e.preventDefault();
	}
</script>

<svelte:head>
	<title>{tr('Bank Sync')} - Norviq</title>
	<meta name="description" content="Connect a bank to Norviq for read-only transaction sync." />
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-document-page settings-modern-page settings-banks">
	<vigil.SettingsShell
		backHref="/settings"
		backLabel={tr('← Settings')}
		title={tr('Bank Sync')}
		subtitle={tr('Norviq reads transactions only — it can never move money or make payments.')}
	>
		{#if vm.successMessage !== ''}
			<p class="rounded-lg bg-success/10 px-4 py-3 text-sm text-success">
				{tLabel(vm.successMessage)}
			</p>
		{/if}
		{#if vm.errorMessage !== ''}
			<p class="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
				{tLabel(vm.errorMessage)}
			</p>
		{/if}
		{#if !vm.isPro}
			<div class="glass-card dash-panel text-center">
				<p class="text-sm text-muted-foreground">{tr('Bank sync is a Pro feature.')}</p>
				<PrimaryButton href="/settings/subscription" class="mt-4 inline-block px-5 py-2 text-sm"
					>{tr('Upgrade to Pro')}</PrimaryButton
				>
			</div>
		{:else}
			<section id="bank-connections" class="glass-card dash-panel space-y-4">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="nq-panel-title">{tr('Connected banks')}</h2>
					<NativeButton
						class="btn-primary !w-auto px-4 py-2 text-sm"
						onclick={() => bankLink.connect()}
						disabled={bankLink.loading}
					>
						{#if bankLink.loading}<span>{tr('Connecting…')}</span>{:else}<span
								>{tr('Connect a bank')}</span
							>{/if}
					</NativeButton>
				</div>
				{#if bankLink.error}
					<p class="text-sm text-danger">{tLabel(bankLink.error)}</p>
				{/if}
				<EuropeanBankPicker />
				{#if vm.connections.length === 0}
					<EmptyState
						title={tr('No banks connected yet')}
						description={tr(
							'Link a bank above to sync transactions into your expenses automatically.'
						)}
					/>
				{:else}
					<ul class="space-y-3">
						{#each vm.connections as c (c.id)}
							<li class="rounded-xl border border-[var(--border)] p-4 wrap-anywhere">
								<div class="flex items-center justify-between gap-3">
									<span class="min-w-0 font-medium">{c.institution}</span>
									<span
										class="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] px-2 py-0.5 text-xs"
										>{tLabel(c.statusLabel)}</span
									>
								</div>
								{#if c.accountsLine !== ''}
									<p class="mt-1 text-sm text-muted-foreground">{tLabel(c.accountsLine)}</p>
								{/if}
								{#if c.lastSynced !== ''}
									<p class="mt-1 text-xs text-muted-foreground">
										{tr('Last synced %@', c.lastSynced)}
									</p>
								{/if}
								<div class="mt-3 flex gap-4 text-sm">
									<form class="contents" method="POST" action="?/sync" use:enhance={withSpinner()}>
										<input type="hidden" name="id" value={c.id} />
										<button
											type="submit"
											class="font-semibold text-muted-foreground hover:opacity-100"
											>{tr('Sync')}</button
										>
									</form>
									<form
										class="contents"
										method="POST"
										action="?/disconnect"
										use:enhance={withSpinner()}
									>
										<input type="hidden" name="id" value={c.id} />
										<button
											type="submit"
											class="font-semibold text-danger hover:text-danger"
											onclick={confirmDisconnect}>{tr('Disconnect')}</button
										>
									</form>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<!-- Folded when there is nothing to review (the usual state), never folded over pending work. -->
			<CollapsibleSection title={tr('Review transactions')} open={vm.suggestions.length > 0}>
				{#if vm.suggestions.length === 0}
					<p class="text-sm text-muted-foreground">
						{tr('Nothing to review. Synced transactions appear here.')}
					</p>
				{:else}
					<ul class="space-y-3">
						{#each vm.suggestions as t (t.id)}
							<li class="rounded-xl border border-[var(--border)] p-4 wrap-anywhere">
								<div class="flex items-center justify-between gap-3">
									<span class="min-w-0 font-medium">{t.title}</span>
									<span class="vigil-mono shrink-0 font-semibold tabular-nums">{t.amount}</span>
								</div>
								<p class="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
									<span>{tLabel(t.date)}</span>
									{#if t.pending}
										<span>{tr('Pending')}</span>
									{/if}
									{#if t.possibleDuplicate}
										<span class="text-warning">{tr('Possible duplicate')}</span>
									{/if}
								</p>
								<form
									class="mt-3 flex flex-wrap items-center gap-2"
									method="POST"
									action="?/import"
									use:enhance={withSpinner()}
								>
									<input type="hidden" name="id" value={t.id} />
									<SelectField
										name="pillar"
										required
										class="!w-auto text-sm"
										aria-label={tr('Budget pillar')}
										options={pillarSelectOptions}
									/>
									<SubmitButton class="h-[42px] !w-auto px-3 text-sm"
										>{tr('Add as expense')}</SubmitButton
									>
									<button
										type="submit"
										formaction="?/dismiss"
										formnovalidate
										class="h-[42px] px-3 text-sm text-danger hover:text-danger"
										>{tr('Dismiss')}</button
									>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
			</CollapsibleSection>
		{/if}
	</vigil.SettingsShell>
</div>
