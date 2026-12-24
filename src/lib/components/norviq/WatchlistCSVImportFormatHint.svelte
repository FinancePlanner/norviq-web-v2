<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
</script>

<!-- components.WatchlistCSVImportFormatHint -->
<div
	class="csv-import-format-hint rounded-lg border border-[var(--border)] bg-[color-mix(in_srgb,var(--color-card-bg)_88%,transparent)] p-4 text-sm"
>
	<p class="font-semibold">{t('Watchlist CSV format')}</p>
	<p class="mt-2 opacity-70">
		{t('Include a header row. Required column:')} <code>symbol</code>
		{t('or')} <code>ticker</code>.
		<code>notes</code>, <code>note</code>, <code>memo</code>
		{t('or')} <code>comment</code>
		{t('is optional.')}
	</p>
	<code class="mt-2 block font-mono text-xs">symbol,notes</code>
</div>
