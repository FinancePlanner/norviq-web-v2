<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
</script>

<!-- components.CSVImportFormatHint -->
<div
	class="csv-import-format-hint rounded-lg border border-[var(--border)] bg-[color-mix(in_srgb,var(--color-card-bg)_88%,transparent)] p-4 text-sm"
>
	<p class="font-semibold">{t('CSV format')}</p>
	<p class="mt-2 opacity-70">
		{t('Include a header row. Required column:')} <code>symbol</code> ({t('or')}
		<code>ticker</code>).
		<code>shares</code>, <code>buy_price</code>
		{t('and')} <code>buy_date</code>
		{t('are optional; empty values default to 0 shares, $0 cost and today.')}
		<code>notes</code>
		{t('is optional.')}
		{t('Also accepted:')} <code>quantity</code>, <code>average_cost</code>.
	</p>
	<code class="mt-2 block font-mono text-xs wrap-anywhere"
		>symbol,shares,buy_price,buy_date,notes</code
	>
</div>
