<script lang="ts">
	// intelligence.SourceFooter: source, as-of date and cadence under a block of data.
	// No card and no outer margin: its container spaces it.
	import { t, locale } from '#lib/i18n/context.svelte.js';
	import { sourceParts, type DataMeta } from '#lib/data-meta.js';

	let { meta }: { meta: DataMeta } = $props();

	const parts = $derived(sourceParts(meta, t, locale()));
	const href = $derived(meta.sourceUrl?.startsWith('https://') ? meta.sourceUrl : null);
</script>

<div class="vigil-source">
	<p>
		{#if href}<a {href} rel="noreferrer">{parts.source}</a>{:else}<span>{parts.source}</span
			>{/if}{#if parts.date}{' · '}<span class={['vigil-source-date', meta.stale && 'is-stale']}
				>{parts.date}</span
			>{/if}{#if parts.staleNote}{' · '}<span class="is-stale">{parts.staleNote}</span
			>{/if}{#if parts.cadence}{' · '}<span>{parts.cadence}</span>{/if}
	</p>
	{#if meta.notice}<p>{meta.notice}</p>{/if}
</div>

<style>
	.vigil-source {
		font-size: 0.75rem;
		color: var(--muted-foreground);
		overflow-wrap: anywhere;
	}
	p {
		margin: 0;
	}
	a {
		text-decoration: underline;
	}
	.is-stale {
		color: var(--color-warning);
	}
</style>
