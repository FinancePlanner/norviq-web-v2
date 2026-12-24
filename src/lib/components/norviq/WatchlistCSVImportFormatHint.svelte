<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
</script>

<!-- components.WatchlistCSVImportFormatHint -->
<div
	class="csv-import-format-hint rounded-lg border border-[var(--border)] bg-[color-mix(in_srgb,var(--color-card-bg)_88%,transparent)] p-4 text-sm"
>
	<p class="font-semibold">{t('Watchlist CSV format')}</p>
	<p class="mt-2 opacity-70">
		Include a header row. Required column: <code>symbol</code> or <code>ticker</code>.
		<code>notes</code>, <code>note</code>, <code>memo</code>, or <code>comment</code> is optional.
	</p>
	<code class="mt-2 block font-mono text-xs">symbol,notes</code>
</div>
