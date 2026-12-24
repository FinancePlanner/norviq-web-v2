<script lang="ts">
	// Go settings.AboutPage(AboutViewModel{Version: "1.0"}).
	import { BrandLogo } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { capture } from '#lib/analytics/index.js';
	import { DiscordURL } from '#lib/discord.js';

	const version = '1.0';
</script>

<svelte:head>
	<title>{t('About')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div
	class="app-page-content vigil-document-page settings-modern-page settings-section-page settings-about"
>
	<vigil.SettingsShell backHref="/settings" backLabel={t('← Settings')} title={t('About Norviq')}>
		<div class="text-center">
			<BrandLogo variant="full-large" />
		</div>
		<nav class="mt-8 space-y-2">
			<a
				href="https://www.norviq.org/privacy"
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener">{t('Privacy policy')}</a
			>
			<a
				href="https://www.norviq.org/terms"
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener">{t('Terms of service')}</a
			>
			<a
				href="https://www.norviq.org/legal"
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener">{t('Legal notice')}</a
			>
			<a
				href="https://www.norviq.org/security"
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener">{t('Security')}</a
			>
			<a
				href="https://instagram.com/norviqplan"
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener">{t('Follow on Instagram')}</a
			>
			<a
				href="https://x.com/NorviqPlanner"
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener">{t('Follow on X')}</a
			>
			<a
				href={DiscordURL}
				class="settings-about-link glass-card block px-5 py-4"
				target="_blank"
				rel="noopener noreferrer"
				onclick={() => capture('discord_link_clicked', { surface: 'settings' })}
				>{t('Join us on Discord')}</a
			>
		</nav>
		<p class="mt-8 text-center text-xs opacity-40">{t('Version %@', version)}</p>
	</vigil.SettingsShell>
</div>
