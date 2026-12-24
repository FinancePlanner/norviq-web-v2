<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	// Footer: the summary's three totals. Cell edits replace it (Go: out of band).
	import type { FooterVM } from '../types.js';

	let { vm }: { vm: FooterVM } = $props();
</script>

{#snippet footerStat(label: string, value: string, note: string)}
	<div class="rounded-xl border border-border p-3">
		<p class="text-footnote text-muted-foreground">{tLabel(label)}</p>
		<p class="text-title3 font-semibold tabular-nums">{value}</p>
		{#if note}
			<p class="text-footnote text-muted-foreground">{note}</p>
		{/if}
	</div>
{/snippet}

<div id="terminal-footer" class="grid gap-3 sm:grid-cols-3" hidden={!vm.visible}>
	{@render footerStat(t('Total value wanted'), vm.totalValueWanted, '')}
	{@render footerStat(t('Still needed at terminal prices'), vm.totalStillNeeded, '')}
	{@render footerStat(t("Capital at today's price"), vm.totalCapitalToday, tLabel(vm.pricedNote))}
</div>
