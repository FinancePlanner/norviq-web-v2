<script lang="ts">
	// templates.OnboardingLayout: topbar (logo + log out), then the page. A page draws its own bar and
	// sets its own space, or is `roomy`.
	// <meta name="robots" content="noindex"> is onboarding.MetaTags(); the <title> comes from each
	// page.
	import { t } from '#lib/i18n/context.svelte.js';
	import type { Snippet } from 'svelte';
	import BrandLogo from '#lib/components/norviq/BrandLogo.svelte';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';

	let { roomy = false, children }: { roomy?: boolean; children?: Snippet } = $props();

	// <body class="onboarding-body">
	$effect(() => {
		document.body.classList.add('onboarding-body');
		return () => document.body.classList.remove('onboarding-body');
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mesh-bg fixed inset-0 -z-10" aria-hidden="true"></div>
<!-- Opening one of its pages can finish onboarding or use up the page set aside at sign-in, so it
     waits for a click. -->
<div class="onboarding-shell" class:plain={!roomy} data-sveltekit-preload-data="false">
	<header class="onboarding-topbar">
		<a href="/dashboard" class="logo flex items-center gap-2" aria-label="Norviq">
			<BrandLogo variant="icon" />
		</a>
		<form method="POST" action="/logout">
			<NativeButton type="submit" class="app-logout-btn text-sm">{t('Log out')}</NativeButton>
		</form>
	</header>
	<div
		id="main-content"
		class={['onboarding-content mx-auto w-full max-w-3xl px-4', roomy && 'pt-16 pb-8']}
	>
		{@render children?.()}
	</div>
</div>

<style>
	.plain .onboarding-topbar {
		padding-block: var(--space-2);
	}
	.plain .logo {
		min-width: 2.75rem;
		min-height: 2.75rem;
		/* The mark is smaller than its link and centred in it. */
		margin-inline-start: -0.125rem;
	}
	.plain :global(.norviq-logo) {
		width: 2.5rem;
		height: 2.5rem;
	}
	.plain :global(.app-logout-btn) {
		min-height: 2.75rem;
		border: 0;
		font-size: var(--text-subhead);
		font-weight: 400;
	}
</style>
