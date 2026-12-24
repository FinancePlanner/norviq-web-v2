<script lang="ts">
	// onboarding.DonePage
	import { t } from '#lib/i18n/context.svelte.js';
	import Icon from '#lib/components/norviq/tui/Icon.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
</script>

<svelte:head><title>{t("You're set")} - Norviq</title></svelte:head>

<div class="onboarding-page onboarding-modern-page onboarding-done text-center">
	<div class="onboarding-hero onboarding-step-card glass-card p-8 md:p-12">
		<div class="onboarding-done-badge" aria-hidden="true">
			<Icon name="check" class="h-8 w-8" />
		</div>
		<h1 class="onboarding-title mt-6">{t("You're ready")}</h1>
		<p class="onboarding-lead mx-auto mt-4 max-w-md">
			{t('Open the dashboard to see your portfolio, spending and goals.')}
		</p>
		<form method="POST" action="/onboarding/complete" class="mt-8">
			<SubmitButton class="inline-flex w-auto px-8">{t('Go to dashboard')}</SubmitButton>
		</form>
	</div>
</div>
