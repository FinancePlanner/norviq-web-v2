<script lang="ts">
	// dashboard.FocusPointsTeaser(points, goalsError): the dashboard's read-only
	// preview. Pass focusPointsTeaser(points) for the three-row cap.
	import { t } from '#lib/i18n/context.svelte.js';
	import type { FocusPointVM } from '../types.js';
	import PanelHeader from '#lib/components/norviq/vigil/PanelHeader.svelte';
	import FocusPointRow from './FocusPointRow.svelte';

	let {
		points,
		goalsError = false
	}: { points: FocusPointVM[] | null | undefined; goalsError?: boolean } = $props();
</script>

<div class="dash-panel focus-teaser">
	<PanelHeader title={t('Focus this week')} desc={t('Goals and habits')}>
		{#snippet trailing()}
			<a href="/dashboard/insights" class="dash-panel-link">{t('Manage')}</a>
		{/snippet}
	</PanelHeader>
	{#if goalsError}
		<p class="overview-empty">{t('Focus points unavailable right now.')}</p>
	{:else if !points || points.length === 0}
		<p class="overview-empty">{t('No focus points yet - add one on Insights.')}</p>
	{:else}
		<ul class="focus-points-list">
			{#each points as point (point.id)}
				<FocusPointRow {point} />
			{/each}
		</ul>
	{/if}
</div>
