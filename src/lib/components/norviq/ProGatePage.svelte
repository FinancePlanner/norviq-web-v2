<script lang="ts">
	// components.ProGatePage(featureName) — full-page gate (deliberately not a
	// plan chooser: prices live only on /settings/subscription).
	import { t } from '#lib/i18n/context.svelte.js';
	import Bell from '@lucide/svelte/icons/bell';
	import BookOpenText from '@lucide/svelte/icons/book-open-text';
	import FileText from '@lucide/svelte/icons/file-text';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import PrimaryButton from './PrimaryButton.svelte';
	import ProFeatureRow from './ProFeatureRow.svelte';
	import ProGateHero from './ProGateHero.svelte';

	let { featureName }: { featureName: string } = $props();
</script>

<div class="app-page-content vigil-document-page pro-gate-page settings-modern-page">
	<ProGateHero {featureName} />
	<div class="pro-gate-features mt-8 grid gap-3 sm:grid-cols-2">
		<ProFeatureRow
			icon={BookOpenText}
			title={t('Research and statements')}
			description={t('Fundamentals, chart builder, scenarios, and earnings')}
		/>
		<ProFeatureRow
			icon={Bell}
			title={t('Alerts and bank sync')}
			description={t('Price targets plus read-only bank connections')}
		/>
		<ProFeatureRow
			icon={MessageCircle}
			title={t('AI assistant')}
			description={t('Ask Q without a monthly limit, or connect Claude, ChatGPT and others')}
		/>
		<ProFeatureRow
			icon={FileText}
			title={t('Tax and advanced reports')}
			description={t('Tax strategy plus scheduled PDF and Excel reports')}
		/>
	</div>
	<div class="mt-8">
		<PrimaryButton href="/settings/subscription">{t('See plans and pricing')}</PrimaryButton>
		<p class="pro-gate-terms">
			{t(
				'Billed yearly or monthly. Cancel anytime. Price, currency and any free-trial terms are shown on the subscription page before you buy. Nothing is charged from this screen.'
			)}
		</p>
	</div>
</div>
