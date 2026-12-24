<script lang="ts">
	// components.ProGatePage(featureName) — full-page gate (deliberately not a
	// plan chooser: prices live only on /settings/subscription).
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
			title="Research and statements"
			description="Fundamentals, chart builder, scenarios, and earnings"
		/>
		<ProFeatureRow
			icon={Bell}
			title="Alerts and bank sync"
			description="Price targets plus read-only bank connections"
		/>
		<ProFeatureRow
			icon={MessageCircle}
			title="AI assistant"
			description="Ask Q, or connect Claude, ChatGPT and others"
		/>
		<ProFeatureRow
			icon={FileText}
			title="Tax and advanced reports"
			description="Tax strategy plus scheduled PDF and Excel reports"
		/>
	</div>
	<div class="mt-8">
		<PrimaryButton href="/settings/subscription">See plans and pricing</PrimaryButton>
		<p class="pro-gate-terms">
			Billed yearly or monthly. Cancel anytime. Price, currency and any free-trial terms are shown
			on the subscription page before you buy. Nothing is charged from this screen.
		</p>
	</div>
</div>
