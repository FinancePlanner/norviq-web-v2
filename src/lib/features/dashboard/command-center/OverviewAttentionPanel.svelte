<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	// dashboard.OverviewAttentionPanel: only the warning and setup states.
	import { overviewAttention } from './overview.js';
	import type { OverviewViewModel } from './types.js';

	let { vm }: { vm: OverviewViewModel } = $props();
	const attention = $derived(overviewAttention(vm));
</script>

{#if attention.show && (attention.tone === 'warning' || attention.tone === 'setup')}
	<section
		class={'overview-subheader overview-subheader-' + attention.tone + ' overview-hero-status'}
	>
		<div class="overview-subheader-main">
			<div class="overview-subheader-metric-row">
				<h2 class="overview-subheader-title">{tLabel(attention.title)}</h2>
				{#if attention.metricPositive !== null}
					<span
						class={'overview-change-pill ' +
							(attention.metricPositive ? 'overview-change-positive' : 'overview-change-negative')}
						data-direction={attention.metricPositive ? 'up' : 'down'}
						>{tLabel(attention.description)}</span
					>
					{#if attention.metricSuffix}
						<span class="overview-subheader-metric-suffix">{tLabel(attention.metricSuffix)}</span>
					{/if}
				{:else if attention.description}
					<p class="overview-subheader-copy">{tLabel(attention.description)}</p>
				{/if}
			</div>
			{#if attention.secondary}
				<p class="overview-subheader-guidance">{tLabel(attention.secondary)}</p>
			{/if}
		</div>
		{#if attention.actionHref}
			<a href={attention.actionHref} class="instrument-action overview-hero-primary shrink-0"
				>{tLabel(attention.actionLabel)}</a
			>
		{/if}
	</section>
{/if}
