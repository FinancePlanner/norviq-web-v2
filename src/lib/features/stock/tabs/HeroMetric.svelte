<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	// stock.stockHeroMetric
	let {
		label,
		value,
		sentiment = ''
	}: { label: string; value: string; sentiment?: string } = $props();

	const spoken: Record<string, string> = {
		'3M': t('3 month'),
		'6M': t('6 month'),
		YTD: t('year to date')
	};
	const aria = $derived((spoken[label] || label) + ' ' + value);
</script>

<div class="command-metric" aria-label={aria}>
	<span class="command-metric-label">{tLabel(label)}</span>
	<span class={['command-metric-value', sentiment]}>{value}</span>
</div>
