<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';

	// onboarding.ProgressBar(activeStep)
	let { activeStep }: { activeStep: number } = $props();

	const onboardingSteps = [t('Plan'), t('Import'), t('Budget'), t('Done')];

	function progressItemClass(step: number, active: number): string {
		const base = 'onboarding-progress-item';
		if (step < active) return base + ' onboarding-progress-item-done';
		if (step === active) return base + ' onboarding-progress-item-active';
		return base;
	}
</script>

<nav class="onboarding-progress" aria-label={t('Setup progress')}>
	<ol class="onboarding-progress-list">
		{#each onboardingSteps as label, i (label)}
			<li class={progressItemClass(i + 1, activeStep)}>
				<span class="onboarding-progress-dot" aria-hidden="true">{i + 1}</span>
				<span class="onboarding-progress-label">{tLabel(label)}</span>
			</li>
		{/each}
	</ol>
</nav>
