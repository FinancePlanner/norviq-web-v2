<script lang="ts">
	// settings.APIAccessPage (internal/pages/settings/apiaccess.templ).
	import { enhance } from '$app/forms';
	import {
		CheckboxField,
		CollapsibleSection,
		CopyButton,
		CardHeader,
		EmptyState,
		Field,
		FormErrorBanner,
		PrimaryButton,
		SelectField,
		SubmitButton,
		ToastBanner,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import ConnectPanel from '#lib/features/settings-admin/api-access/ConnectPanel.svelte';
	import { ASSISTANT_EXAMPLES } from '#lib/features/settings-admin/api-access/connect.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The action's failure replaces the load's flash, as the htmx swap of
	// #api-access-feedback did.
	const successMessage = $derived(form ? '' : data.successMessage);
	const errorMessage = $derived(form?.errorMessage ?? data.errorMessage);

	const clientOptions = $derived(
		data.clients.map((c) => ({ value: c.id, label: c.label, selected: c.isActive }))
	);

	const confirmRevoke = withSpinner(({ cancel }) => {
		if (!confirm(t('Revoke this token? Clients using it will stop working.'))) cancel();
	});
</script>

<svelte:head>
	<title>{t('Connect your AI assistant')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-document-page settings-api-access settings-modern-page">
	<vigil.SettingsShell
		backHref="/settings"
		backLabel={t('← Settings')}
		title={t('Connect your AI assistant')}
	>
		<!-- Shown on every plan: the why comes before the Pro gate. -->
		<section class="glass-card mcp-what-it-does p-6" aria-labelledby="mcp-what-title">
			<h2 id="mcp-what-title" class="text-lg leading-none font-semibold tracking-tight">
				{t('What can it do?')}
			</h2>
			<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
				{t('Ask your assistant about your money in plain words. Included with Pro.')}
			</p>
			<ul class="mt-4 space-y-2 text-sm">
				{#each ASSISTANT_EXAMPLES as example (example.tool)}
					<li
						class="rounded-lg border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] px-3 py-2"
					>
						“{t(example.question)}”
					</li>
				{/each}
			</ul>
			<p class="mt-3 text-sm">
				<a href="/mcp" class="underline">{t('Full guide')}</a>
			</p>
		</section>
		<section class="glass-card mcp-engine-room mt-6 p-6">
			<CardHeader
				title={t('Access tokens')}
				desc={t(
					'Create a token for each assistant. Revoke it and the assistant loses access immediately.'
				)}
			/>
			<div class="mt-4 text-sm text-muted-foreground" role="note">
				<p class="font-medium text-foreground">{t('Who pays for AI usage')}</p>
				<p class="mt-1">
					{t(
						'A token opens your Norviq data only. It is not an OpenAI or Anthropic API key. Your assistant bills you for its own usage.'
					)}
				</p>
				<p class="mt-2">
					{t(
						'Data accessed with a token goes to the AI client you connect and is handled under that client’s own privacy terms, not Norviq’s.'
					)}
					<a href="/privacy#mcp" class="underline" target="_blank" rel="noopener"
						>{t('Privacy policy')}</a
					>
				</p>
			</div>
		</section>
		<div id="api-access-feedback" class="contents">
			<ToastBanner message={tLabel(successMessage)} />
			<FormErrorBanner message={tLabel(errorMessage)} />
		</div>
		{#if !data.isPro}
			<div class="glass-card mt-6 p-6">
				<h2 class="text-lg leading-none font-semibold tracking-tight">
					{t('Norviq Pro required')}
				</h2>
				<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
					{t('Connecting external AI clients is a Pro feature. Upgrade to create access tokens.')}
				</p>
				<PrimaryButton href="/settings/subscription" class="mt-4 inline-block px-6"
					>{t('See plans')}</PrimaryButton
				>
			</div>
		{:else}
			{#if data.newToken !== ''}
				<div class="glass-card mt-6 space-y-2 border border-success/40 p-6">
					<h2 class="text-lg leading-none font-semibold tracking-tight">
						{t('Copy your new token now')}
					</h2>
					<p class="text-xs text-muted-foreground">
						{t('This is the only time it will be shown. Store it somewhere safe.')}
					</p>
					<div class="mcp-snippet">
						<code
							id="new-token-value"
							class="mcp-code-block mcp-snippet-code block rounded-xl p-3 text-sm break-all"
							>{data.newToken}</code
						>
						<span class="mcp-snippet-copy">
							<CopyButton targetId="new-token-value" />
						</span>
					</div>
				</div>
			{/if}
			<CollapsibleSection title={t('New token')}>
				<form class="space-y-4" method="POST" action="?/create" use:enhance={withSpinner()}>
					<Field
						id="token-name"
						name="name"
						label={t('Name')}
						placeholder={t('e.g. Claude desktop, Hermes VPS')}
						required
						wrapperClass="space-y-2"
						maxlength={100}
					/>
					<div class="space-y-2">
						<span class="field-label">{t('Permissions')}</span>
						{#each data.availableScopes as scope (scope.value)}
							<label class="flex items-center gap-2">
								<CheckboxField
									id={'scope-' + scope.value}
									name="scopes"
									value={scope.value}
									checked={scope.checked}
									aria-label={scope.value}
								/>
								<span>{tLabel(scope.label)}</span>
							</label>
						{/each}
					</div>
					<SelectField
						id="token-client"
						name="client"
						label={t('Connecting from')}
						wrapperClass="space-y-2"
						options={clientOptions}
					/>
					<Field
						id="token-expiry"
						name="expiresInDays"
						label={t('Expires in (days)')}
						type="number"
						value="90"
						wrapperClass="space-y-2"
						min="1"
						max="365"
					/>
					<SubmitButton class="w-auto px-6">{t('Create token')}</SubmitButton>
				</form>
			</CollapsibleSection>
			{#if data.mcpEndpoint !== ''}
				<CollapsibleSection title={t('Connection details')}>
					<div class="space-y-4">
						<div class="space-y-2">
							<span class="field-label">{t('Server address')}</span>
							<code class="mcp-code-block block rounded-xl p-3 font-mono text-sm break-all"
								>{data.mcpEndpoint}</code
							>
						</div>
						<div
							class="rounded-lg border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] px-4 py-3 text-sm"
						>
							<p class="font-medium">{t('What you can ask for')}</p>
							<ul class="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
								<li>{t('Expenses, categories, recurring, CSV import/export')}</li>
								<li>{t('Spending reports, budgets, and goals')}</li>
								<li>{t('Quotes, symbol search, market insights')}</li>
								<li>{t('Tax dashboard and loss carryforwards')}</li>
							</ul>
							<p class="mt-2 text-xs text-muted-foreground">
								{t('This depends on the permissions you give the token.')}
							</p>
						</div>
						<p class="text-xs text-muted-foreground">
							{t(
								'Give a token only the permissions it needs, and revoke tokens you no longer use.'
							)} <a href="/mcp" class="underline">{t('Read the connection guide')}</a>.
						</p>
					</div>
				</CollapsibleSection>
				<ConnectPanel
					activeClient={data.activeClient}
					clients={data.clients}
					mcpEndpoint={data.mcpEndpoint}
					newToken={data.newToken}
					verifyTokenID={data.verifyTokenID}
					verify={data.verify}
				/>
			{/if}
			<div class="mt-6 space-y-3">
				<h2 class="text-lg leading-none font-semibold tracking-tight">{t('Active tokens')}</h2>
				{#if data.tokens.length === 0}
					<EmptyState
						title={t('No access tokens yet')}
						description={t('Create a token above to connect Claude, Cursor or another assistant.')}
					/>
				{:else}
					<vigil.DataTable>
						<thead>
							<tr>
								<th>{t('Token')}</th>
								<th>{t('Scopes')}</th>
								<th>{t('Created')}</th>
								<th>{t('Expires')}</th>
								<th>{t('Last used')}</th>
								<th></th>
							</tr>
						</thead>
						<tbody>
							{#each data.tokens as row (row.id)}
								<tr>
									<td class="mcp-token-name font-medium">{row.name}</td>
									<td class="text-xs text-muted-foreground">{row.scopes.join(', ')}</td>
									<td class="text-xs tabular-nums">{tLabel(row.created)}</td>
									<td class="text-xs tabular-nums">{tLabel(row.expires)}</td>
									<td class="text-xs tabular-nums">{tLabel(row.lastUsed)}</td>
									<td class="text-right">
										<form method="POST" action="?/revoke" use:enhance={confirmRevoke}>
											<input type="hidden" name="id" value={row.id} />
											<SubmitButton class="btn-revoke w-auto px-4">{t('Revoke')}</SubmitButton>
										</form>
									</td>
								</tr>
							{/each}
						</tbody>
					</vigil.DataTable>
				{/if}
			</div>
		{/if}
	</vigil.SettingsShell>
</div>
