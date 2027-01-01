<script lang="ts">
	// In the place of a part that has nothing to show: why, and a way to ask again.
	import { invalidateAll } from '$app/navigation';
	import { t } from '#lib/i18n/context.svelte.js';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';

	import type { Trouble } from '../detail.js';

	let {
		trouble,
		text = trouble === 'refused'
			? t('This is part of Norviq Pro, and your plan could not be confirmed.')
			: t('This part did not load.')
	}: { trouble: Exclude<Trouble, ''>; text?: string } = $props();

	let asking = $state(false);
	async function again() {
		asking = true;
		try {
			await invalidateAll();
		} finally {
			asking = false;
		}
	}
</script>

<div class="glass-card p-5 md:p-6" role="status">
	<p class="text-sm">{text}</p>
	<SecondaryButton class="mt-4 w-auto px-5" onclick={again} disabled={asking}
		>{t('Try again')}</SecondaryButton
	>
</div>
