<script lang="ts">
	// assistant.Message.
	import type { MessageRow } from '../types.js';
	import ActionSlot from './ActionSlot.svelte';
	import MemoCard from './MemoCard.svelte';

	let { message, onreply }: { message: MessageRow; onreply: (message: MessageRow) => void } =
		$props();

	// Every turn reloads the conversation with new message objects. The count stays equal, so the
	// card of an earlier reply is not loaded and drawn again. Never 0: assistant.server.ts drops a
	// chart without panels.
	const panels = $derived(message.chart?.panels.length as 1 | 2 | 3 | 4 | undefined);

	// marked is loaded only once a Q reply is on screen: a static import would add it to every
	// app route, since Quick Q lives in the app layout (scripts/size-budget.mjs).
	let renderMd: ((src: string) => string) | null = $state(null);
	$effect(() => {
		if (message.role !== 'assistant' || renderMd) return;
		void import('#lib/markdown.js').then((m) => (renderMd = m.render));
	});
</script>

<div class={['muse-message', message.role]} id={'assistant-message-' + message.id}>
	{#if message.caption !== ''}
		<p class="muse-caption" data-muse-caption>{message.caption}</p>
	{/if}
	<div class="muse-bubble">
		{#if message.role === 'assistant' && renderMd}
			<!-- Q replies are Markdown. render() is the article allowlist: raw HTML is dropped. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitised by #lib/markdown.js -->
			<div class="muse-text muse-md">{@html renderMd(message.content)}</div>
		{:else}
			<div class="muse-text">{message.content}</div>
		{/if}
		<time class="muse-time">{message.createdAt}</time>
		<!-- Loaded only for a reply with a chart, as marked is. Without one there is nothing to wait
		     for and no component, so nothing renders. If the card cannot load, the text stands alone. -->
		{#await panels && import('../chart-card.js').then((m) => m.load())}
			<div class="q-chart-wait" style="--panels:{panels}"></div>
		{:then ChartCard}
			<ChartCard chart={message.chart!} />
		{:catch}<!-- The text stands alone. -->{/await}
		{#if message.action}
			<ActionSlot action={message.action} {onreply} />
		{/if}
		{#if message.memo}
			<MemoCard memo={message.memo} />
		{/if}
	</div>
</div>

<style>
	/* Global names add no scoping code to a component that every app route loads. */

	/* The chart card measures its own width, so it gives the bubble none: the bubble takes the row. */
	:global(.muse-bubble:has(> .q-chart, > .q-chart-wait)) {
		width: 100%;
		max-width: 100%;
	}
	/* The space the card will take (ChartCard.svelte), so the transcript does not jump. */
	:global(.q-chart-wait) {
		container: q-chart / inline-size;
	}
	:global(.q-chart-wait::before) {
		--rows: var(--panels);
		content: '';
		display: block;
		height: calc(6.75rem + var(--rows) * 16.25rem);
	}
	@container q-chart (min-width: 30rem) {
		:global(.q-chart-wait::before) {
			--rows: round(up, var(--panels) / 2, 1);
		}
	}
	@container q-chart (min-width: 900px) {
		:global(.q-chart-wait::before) {
			--rows: round(up, var(--panels) / 3, 1);
		}
	}
</style>
