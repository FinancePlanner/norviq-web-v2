<script lang="ts">
	// I. Sources and methodology: what the edition is made of, and what it lacks.
	import type { EditionStrings } from './strings.js';
	import type { ProvenanceVM, SourceVM } from './types.js';

	let {
		labels: L,
		editionId,
		revision,
		publishedTime,
		dataAsOfTime,
		hasEdition,
		degraded,
		sources,
		missing,
		provenance,
		analysisNote
	}: {
		labels: EditionStrings;
		editionId: string;
		revision: number;
		publishedTime: string;
		dataAsOfTime: string;
		hasEdition: boolean;
		degraded: boolean;
		sources: SourceVM[];
		missing: string[];
		provenance: ProvenanceVM | null;
		analysisNote: boolean;
	} = $props();
</script>

<section class="mi-method" aria-labelledby="mi-method-title">
	<h2 id="mi-method-title" class="mi-section-title">{L.sourcesAndMethodology}</h2>
	{#if sources.length}
		<h3 class="mi-label">{L.citedSources}</h3>
		<ul class="mi-sources" role="list">
			{#each sources as s (s.url)}
				<li>
					<a class="mi-source" href={s.url} rel="nofollow noopener noreferrer" target="_blank"
						>{s.publisher}</a
					>{#if s.title}
						— {s.title}{/if}{#if s.published}
						· {s.published}{/if}{#if s.unverified}
						({L.sourceUnverified}){/if}
				</li>
			{/each}
		</ul>
	{/if}
	<h3 class="mi-label">{L.marketData}</h3>
	<p>
		{L.marketDataMethod}
		{#if dataAsOfTime}
			{L.marketDataAsOf} {dataAsOfTime} {L.lisbonTime}.
		{/if}
	</p>
	<h3 class="mi-label">{L.howWritten}</h3>
	<p>
		{L.howWrittenBody}
	</p>
	{#if analysisNote}
		<p class="mi-analysis-note">{L.analysisNote}</p>
	{/if}
	{#if provenance}
		<h3 class="mi-label">{L.howProduced}</h3>
		{#if provenance.attempts.length}
			<ul>
				{#each provenance.attempts as a, i (i)}
					<li>{a}</li>
				{/each}
			</ul>
		{/if}
		{#if provenance.lines.length}
			<ul>
				{#each provenance.lines as l, i (i)}
					<li>{l}</li>
				{/each}
			</ul>
		{/if}
	{/if}
	{#if degraded}
		<p>
			{L.degradedBody}
		</p>
	{/if}
	{#if missing.length}
		<h3 class="mi-label">{L.notAvailable}</h3>
		<ul>
			{#each missing as m (m)}
				<li>{m}</li>
			{/each}
		</ul>
	{/if}
	<h3 class="mi-label">{L.edition}</h3>
	<p>
		{editionId}{#if revision}&nbsp;· {L.revision} {revision}{/if}{#if publishedTime}&nbsp;· {L.published}
			{publishedTime}
			{L.lisbonTime}{/if}
	</p>
	{#if !hasEdition}
		<p>{L.legacyNote}</p>
	{/if}
	<p>{L.disclaimer}</p>
</section>
