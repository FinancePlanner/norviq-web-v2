<script lang="ts">
	// RequireAuth group (hooks.server.ts); every /onboarding page renders in
	// OnboardingLayout. A page's load returns its progress `step`, unless it draws its own bar.
	import { page } from '$app/state';
	import OnboardingLayout from '#lib/features/auth-onboarding/onboarding/OnboardingLayout.svelte';

	let { children } = $props();
</script>

<OnboardingLayout step={page.data.step as number | undefined}>
	{@render children()}
</OnboardingLayout>
