<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import type { PilotFollowingVM } from './pilot-following.js';

	// components.PilotFollowingBanner(vm)
	let { vm }: { vm: PilotFollowingVM } = $props();
</script>

<div
	class="mt-4 rounded-lg border border-[var(--color-tint)]/25 bg-[var(--color-tint)]/5 px-4 py-3 text-sm"
	role="note"
	data-pilot-following="true"
>
	<p>
		<span class="font-medium">{t('Following %@', vm.pilotName)}</span>
		{#if vm.paused}
			<span class="text-muted-foreground">({t('paused')})</span>
		{/if}
	</p>
	<p class="mt-1 text-muted-foreground">
		{t('Trades here are simulated copies of disclosed trades. Stop following to edit by hand.')}
	</p>
	<a class="mt-2 inline-block font-medium hover:text-[var(--color-tint)]" href={vm.followHref}
		>{t('View follow')}</a
	>
</div>
