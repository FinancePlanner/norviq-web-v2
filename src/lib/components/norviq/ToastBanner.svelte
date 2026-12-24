<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	// components.ToastBanner(message) — the inline success banner (not a toast popup).
	let { message = '' }: { message?: string | null } = $props();
</script>

{#if message}
	<div class="success-banner" role="status">
		{tLabel(message)}
	</div>
{/if}
