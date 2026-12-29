<script lang="ts">
	// The composer's error line. A refusal that a plan lifts links to the plans.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { isPlanRefusal } from '../stream.js';

	let { text }: { text: string } = $props();
</script>

{tLabel(text)}
{#if isPlanRefusal(text)}
	<a href="/settings/subscription" class="font-semibold underline">{t('See plans')}</a>
{/if}
