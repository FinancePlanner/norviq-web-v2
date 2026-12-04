<script lang="ts">
	// D. Lead story and F. market-moving developments.
	import StoryMeta from './StoryMeta.svelte';
	import type { StoryVM } from './types.js';

	let {
		lead,
		developments,
		leadTitle,
		developmentsTitle,
		sourceLabel,
		analysisLabel,
		whyLabel,
		hasWhy
	}: {
		lead: StoryVM | null;
		developments: StoryVM[];
		leadTitle: string;
		developmentsTitle: string;
		sourceLabel: string;
		analysisLabel: string;
		whyLabel: string;
		hasWhy: boolean;
	} = $props();
</script>

{#snippet body(story: StoryVM)}
	{#if story.headline}
		{#if story.category}
			<p class="mi-label">{story.category}</p>
		{/if}
		<h3 class="mi-story-title" id={story.anchor || undefined}>{story.headline}</h3>
	{/if}
	<p>{story.text}</p>
	{#if story.why}
		<p class="mi-why"><strong>{whyLabel}:</strong> {story.why}</p>
	{/if}
	<StoryMeta {story} {sourceLabel} />
{/snippet}

{#if lead}
	<section class="mi-lead" aria-labelledby="mi-lead-title">
		<h2 id="mi-lead-title" class="mi-section-title">
			{leadTitle}{#if lead.why}{' '}<span class="mi-section-note">{analysisLabel}</span>{/if}
		</h2>
		{@render body(lead)}
	</section>
{/if}
{#if developments.length}
	<section aria-labelledby="mi-dev-title">
		<h2 id="mi-dev-title" class="mi-section-title">
			{developmentsTitle}{#if hasWhy}{' '}<span class="mi-section-note">{analysisLabel}</span>{/if}
		</h2>
		<ol class="mi-stories">
			{#each developments as story (story.rank)}
				<li>
					<span class="mi-rank" aria-hidden="true">{story.rank}</span>
					<div>
						{@render body(story)}
					</div>
				</li>
			{/each}
		</ol>
	</section>
{/if}
