<script lang="ts">
	// planning.GrowResultPanel(vm) — internal/pages/planning/grow.templ. Swapped
	// on its own after a preview, so changing a field does not re-render the form.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { EmptyState } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import PlanningChart from './PlanningChart.svelte';
	import { growHorizonLabel, type GrowViewModel } from './vm.js';

	let { vm }: { vm: GrowViewModel } = $props();
</script>

{#if !vm.result}
	<EmptyState
		title={t('Nothing projected yet')}
		description={t(
			'Fill in a starting amount, a monthly contribution and a horizon, then project.'
		)}
	/>
{:else}
	{@const result = vm.result}
	<vigil.Panel titleID="grow-result-title">
		<vigil.PanelHeader
			id="grow-result-title"
			title={t('What it becomes')}
			desc={growHorizonLabel(vm)}
		/>
		<p class="command-metric-value text-[length:var(--font-size-40,2.5rem)] tabular-nums">
			{#if result.showReal}{result.endingValueReal}{:else}{result.endingValue}{/if}
		</p>
		<p class="text-footnote text-muted-foreground">
			{#if result.showReal}
				{t("In today's money. Nominal: %@.", result.endingValue)}
			{:else}
				{t("Nominal. In today's money: %@.", result.endingValueReal)}
			{/if}
		</p>
		<vigil.MetricStrip>
			<vigil.Metric label={t('You put in')} value={result.totalContributed} />
			<vigil.Metric label={t('Growth')} value={result.totalGrowth} sentiment="positive" />
			<vigil.Metric label={t('Growth share')} value={result.growthShare} />
		</vigil.MetricStrip>
		{#if vm.chart}
			<PlanningChart chart={vm.chart} />
		{/if}
		{#if result.sensitivity.length > 0}
			<div class="mt-6">
				<h3 class="command-metric-label mb-2">{t('If the return is different')}</h3>
				<vigil.DataTable>
					<thead>
						<tr>
							<th scope="col">{t('Return')}</th>
							<th scope="col" class="text-right">{t('Ending value')}</th>
						</tr>
					</thead>
					<tbody>
						{#each result.sensitivity as row, i (i)}
							<tr>
								<th scope="row" class="font-normal">
									{row.rate}
									{#if row.isBase}
										<span class="text-footnote text-muted-foreground">{t('(your assumption)')}</span
										>
									{/if}
								</th>
								<td class="text-right tabular-nums">{row.endingValue}</td>
							</tr>
						{/each}
					</tbody>
				</vigil.DataTable>
			</div>
		{/if}
		{#if result.years.length > 0}
			<details class="mt-6">
				<summary class="command-metric-label cursor-pointer">{t('Year by year')}</summary>
				<vigil.DataTable class="mt-2">
					<thead>
						<tr>
							<th scope="col">{t('Year')}</th>
							<th scope="col" class="text-right">{t('Contributed')}</th>
							<th scope="col" class="text-right">{t('Balance')}</th>
							<th scope="col" class="text-right">{t('Growth')}</th>
						</tr>
					</thead>
					<tbody>
						{#each result.years as row, i (i)}
							<tr>
								<th scope="row" class="font-normal">{row.year}</th>
								<td class="text-right tabular-nums">{row.contributed}</td>
								<td class="text-right tabular-nums">{row.balance}</td>
								<td class="text-right tabular-nums">{row.growth}</td>
							</tr>
						{/each}
					</tbody>
				</vigil.DataTable>
			</details>
		{/if}
		{#if result.notes.length > 0}
			<div class="mt-6">
				<h3 class="command-metric-label mb-2">{t('What this assumes')}</h3>
				<ul class="flex flex-col gap-1 text-footnote text-muted-foreground">
					{#each result.notes as note, i (i)}
						<li>{tLabel(note)}</li>
					{/each}
				</ul>
			</div>
		{/if}
	</vigil.Panel>
{/if}
