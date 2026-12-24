<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';

	// components.ProGateHero(featureName)
	let { featureName }: { featureName: string } = $props();
</script>

<div class="pro-gate-hero glass-card p-8 text-center md:p-10">
	<span class="pro-badge">Pro</span>
	<h1 class="mt-4 text-3xl font-bold md:text-4xl">{tLabel(featureName)}</h1>
	<p class="mx-auto mt-3 max-w-lg text-base text-muted-foreground">
		{t('Included with Norviq Pro.')}
	</p>
</div>
