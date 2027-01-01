<script lang="ts">
	// RequireAuth group (hooks.server.ts); every /onboarding page renders in
	// OnboardingLayout. A page's load returns `roomy` when it leaves the space around it to that.
	import { page } from '$app/state';
	import OnboardingLayout from '#lib/features/auth-onboarding/onboarding/OnboardingLayout.svelte';

	let { children } = $props();
</script>

<OnboardingLayout roomy={page.data.roomy === true}>
	{@render children()}
</OnboardingLayout>
