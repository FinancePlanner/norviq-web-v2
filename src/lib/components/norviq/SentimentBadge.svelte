<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	// components.SentimentBadge(vm). Build vm with buildSentimentBadge().
	import { sentimentBadgeClass, sentimentNoDataClass, type SentimentBadgeVM } from './sentiment.js';

	let { vm }: { vm: SentimentBadgeVM } = $props();
</script>

{#if vm.hasReading}
	<span
		class={[
			'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums',
			sentimentBadgeClass(vm.label)
		]}
		title={tLabel(vm.tooltip)}
	>
		<span>{tLabel(vm.label)}</span>
		<span class="font-normal">{tLabel(vm.scoreLabel)}</span>
		{#if vm.hasDelta}
			<span
				class={[
					'text-[11px]',
					vm.deltaUp ? 'text-[var(--color-gain)]' : 'text-[var(--color-loss)]'
				]}
			>
				{tLabel(vm.deltaLabel)}
			</span>
		{/if}
	</span>
{:else}
	<span
		class={['inline-flex items-center rounded-full px-2 py-0.5 text-xs', sentimentNoDataClass()]}
		title={tLabel(vm.tooltip)}
	>
		{tLabel(vm.label)}
	</span>
{/if}
