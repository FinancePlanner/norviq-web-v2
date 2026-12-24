<script lang="ts">
	import { enhance } from '$app/forms';
	import {
		CheckboxField,
		FormErrorBanner,
		SubmitButton,
		ToastBanner,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// The action answers with the re-rendered form state, as Go's NotificationsForm fragment did.
	const vm = $derived(form?.vm ?? data.vm);
</script>

<svelte:head>
	<title>{t('Notifications')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-document-page settings-modern-page settings-section-page">
	<vigil.SettingsShell backHref="/settings" backLabel={t('← Settings')} title={t('Notifications')}>
		<div id="notification-settings-panel">
			{#key vm}
				<form
					class="glass-card space-y-5 p-6"
					method="POST"
					action="?/earnings"
					use:enhance={withSpinner(
						() =>
							async ({ update }) =>
								update({ reset: false, invalidateAll: false })
					)}
				>
					<ToastBanner message={tLabel(vm.successMessage)} />
					<FormErrorBanner message={tLabel(vm.errorMessage)} />
					<div class="flex flex-wrap items-start justify-between gap-4">
						<div class="max-w-xl">
							<p class="font-semibold">{t('Earnings reminders')}</p>
							<p class="mt-2 text-sm text-muted-foreground">
								{t('Get a reminder before the companies you track report earnings.')}
							</p>
						</div>
						<label class="inline-flex items-center gap-3 text-sm font-semibold">
							<CheckboxField
								name="earnings_enabled"
								value="1"
								checked={vm.earningsEnabled}
								aria-label={t('Earnings reminders')}
							/>
							<span>{vm.earningsEnabled ? t('On') : t('Off')}</span>
						</label>
					</div>
					{#if vm.scopeLabel && vm.leadDays}
						<div class="grid gap-3 sm:grid-cols-2">
							<div>
								<p class="field-label">{t('Coverage')}</p>
								<p class="mt-1 text-sm text-muted-foreground">{tLabel(vm.scopeLabel)}</p>
							</div>
							<div>
								<p class="field-label">{t('Reminder timing')}</p>
								<p class="mt-1 text-sm text-muted-foreground">{tLabel(vm.leadDays)}</p>
							</div>
						</div>
					{/if}
					<p class="text-xs text-muted-foreground">
						{t('Turn phone notifications on or off in the iOS app.')}
					</p>
					<SubmitButton class="w-auto px-6">{t('Save notification settings')}</SubmitButton>
				</form>
			{/key}
		</div>
	</vigil.SettingsShell>
</div>
