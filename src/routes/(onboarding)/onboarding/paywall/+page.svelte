<script lang="ts">
	// onboarding.PaywallPage. RevenueCat runs through billingPage() on
	// #subscription-root, with the same data-* contract as the Go page.
	import { t } from '#lib/i18n/context.svelte.js';
	import { billingPage } from '#lib/billing-client.js';
	import { countScreens } from '#lib/features/auth-onboarding/onboarding/count-screens.svelte.js';
	import BrandLogo from '#lib/components/norviq/BrandLogo.svelte';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import SubscriptionPlanCards from '#lib/features/auth-onboarding/onboarding/SubscriptionPlanCards.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	countScreens(() => 'plans');

	// A second press would reach the server after onboarding is over, and lose the first step.
	let goingOn = $state(false);
</script>

<!-- The browser's Back can show the page as it was left. -->
<svelte:window
	onpageshow={(event) => {
		// Not the first showing, which can come after a press.
		if (event.persisted) goingOn = false;
	}}
/>

<svelte:head><title>{t('Norviq Pro')} - Norviq</title></svelte:head>

<div
	class="onboarding-page onboarding-modern-page"
	id="subscription-root"
	data-billing-page="true"
	data-rc-api-key={vm.revenueCatAPIKey}
	data-app-user-id={vm.appUserId}
	data-restore-url="/billing/restore"
	data-continue-url="/onboarding/paywall/continue"
	{@attach billingPage()}
>
	<div class="onboarding-hero onboarding-step-card glass-card p-8 text-center md:p-10">
		<BrandLogo variant="full-large" />
		<h1 class="onboarding-title mt-6">{t('Everything you need.')}</h1>
		<p class="onboarding-lead mx-auto mt-3 max-w-lg">{t('Cancel anytime.')}</p>
	</div>
	<div class="onboarding-step-card glass-card mt-6 p-6 text-left md:p-8">
		<p class="text-footnote font-semibold text-muted-foreground">{t('Wealth')}</p>
		<ul class="mt-4 space-y-3 text-sm">
			<li>{t('Unlimited holdings, watchlists and alerts')}</li>
			<li>{t('10-year projections, chart builder and scenarios')}</li>
		</ul>
		<p class="mt-6 text-footnote font-semibold text-muted-foreground">{t('Spending')}</p>
		<ul class="mt-4 space-y-3 text-sm">
			<li>{t('Auto-categorised expenses, budgets and receipt scanning')}</li>
			<li>{t('Read-only bank sync')}</li>
		</ul>
		<p class="mt-6 text-footnote font-semibold text-muted-foreground">{t('Intelligence')}</p>
		<ul class="mt-4 space-y-3 text-sm">
			<li>{t('Unlimited Q, sentiment insights and macro data')}</li>
			<li>{t('Connections to Claude, ChatGPT and other assistants, and sync across devices')}</li>
		</ul>
	</div>
	<div class="onboarding-step-card glass-card mt-6 p-6 md:p-8">
		<div
			id="billing-error"
			class="mb-4 text-sm text-[var(--color-danger)]"
			hidden
			role="alert"
		></div>
		<div id="billing-status"></div>
		{#if vm.canWebCheckout}
			<SubscriptionPlanCards options={vm.planOptions} />
		{:else}
			<p class="text-sm text-muted-foreground">
				{t('Subscribe in the iOS app, or continue with the free plan.')}
			</p>
			{#if vm.appStoreURL}
				<a
					href={vm.appStoreURL}
					class="btn-primary mt-4 inline-flex px-5"
					target="_blank"
					rel="noopener">{t('Get Norviq on iOS')}</a
				>
			{/if}
		{/if}
		<form
			method="POST"
			action="/onboarding/paywall/continue"
			class="mt-6 text-center"
			onsubmit={() => (goingOn = true)}
		>
			<NativeButton
				type="submit"
				disabled={goingOn}
				class="onboarding-skip-link text-sm text-muted-foreground hover:opacity-100"
				>{t('Continue with limited Norviq')}</NativeButton
			>
			<p class="mx-auto mt-2 max-w-md text-xs text-muted-foreground">
				{t(
					'The free plan includes 1 portfolio, 5 holdings, 10 watchlist items, 1 CSV import a month, 2 active goals and 5 Q requests a month.'
				)}
			</p>
		</form>
		<p class="mt-4 text-center text-xs text-muted-foreground">
			<a href="/privacy">{t('Privacy Policy')}</a>
			<span class="px-2">•</span>
			<a href="/terms">{t('Terms of Use')}</a>
			<span class="px-2">•</span>
			<a href="/legal">{t('Legal notice')}</a>
		</p>
	</div>
</div>
