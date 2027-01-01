<script lang="ts">
	// The month by pillar: a table from 768px, a list below it. A pillar without a
	// goal has no bar and no share, and one over its goal says so in words.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import type { PillarCardVM } from './vm.js';

	let {
		pillars,
		goalsUnknown,
		onedit
	}: {
		pillars: PillarCardVM[];
		/** The budget could not be loaded, so a missing goal says nothing. */
		goalsUnknown: boolean;
		onedit: () => void;
	} = $props();

	const color = (pillar: PillarCardVM) => `background: var(${pillar.colorVar})`;
</script>

{#snippet amount(value: string)}
	{#if value}{value}{:else}<vigil.MoneyText value={null} currency={null} />{/if}
{/snippet}

{#snippet bar(pillar: PillarCardVM)}
	{#if pillar.spentShare !== null}
		<div class="pillar-bar" role="img" aria-label={t('%@%% of goal spent', pillar.spentShare)}>
			<div
				style={`width: ${Math.max(0, Math.min(100, pillar.spentShare))}%; ${color(pillar)}`}
			></div>
		</div>
	{/if}
{/snippet}

{#snippet left(pillar: PillarCardVM)}
	{#if pillar.overspent}
		<span class="text-[var(--color-loss)]">{t('%@ over', pillar.left)}</span>
	{:else}
		{@render amount(pillar.left)}
	{/if}
{/snippet}

{#snippet name(pillar: PillarCardVM)}
	<span class="pillar-square" style={color(pillar)} aria-hidden="true"></span>
	<a href={pillar.detailURL} class="pillar-name font-semibold after:absolute after:inset-0"
		>{tLabel(pillar.label)}</a
	>
{/snippet}

<section>
	<vigil.PanelHeader title={t('Pillars')}>
		{#snippet trailing()}
			<!-- The question for the budget's currency sends people to an action of this name. -->
			<HeadAction data-guide="budget-salary" onclick={onedit}
				>{t('Edit salary and pillar targets')}</HeadAction
			>
		{/snippet}
	</vigil.PanelHeader>

	<table class="pillar-table hidden w-full border-collapse text-subhead md:table">
		<thead>
			<tr class="text-footnote text-muted-foreground">
				<th scope="col" class="pb-2 text-left font-normal">{t('Pillar')}</th>
				<th scope="col" class="pb-2 pl-4 text-right font-normal">{t('Goal')}</th>
				<th scope="col" class="pb-2 pl-4 text-right font-normal">{t('Planned')}</th>
				<th scope="col" class="pb-2 pl-4 text-right font-normal">{t('Spent')}</th>
				<th scope="col" class="pb-2 pl-4 text-right font-normal">{t('Left')}</th>
				<th scope="col" class="w-[16%] pb-2"
					><span class="sr-only">{t('Share of goal spent')}</span></th
				>
			</tr>
		</thead>
		<tbody>
			{#each pillars as pillar (pillar.key)}
				<tr class="pillar-row border-t border-border align-top">
					<th scope="row" class="py-3 text-left font-normal">
						<span class="flex items-baseline gap-3">
							{@render name(pillar)}
						</span>
						<span class="block pl-[1.375rem] text-footnote text-muted-foreground"
							>{tLabel(pillar.hint)}</span
						>
					</th>
					<td>{@render amount(pillar.target)}</td>
					<td>{@render amount(pillar.planned)}</td>
					<td>{@render amount(pillar.spent)}</td>
					<td class="font-semibold">{@render left(pillar)}</td>
					<td class="pl-6"><div class="flex h-5 items-center">{@render bar(pillar)}</div></td>
				</tr>
			{/each}
		</tbody>
	</table>

	<ul class="pillar-list md:hidden">
		{#each pillars as pillar (pillar.key)}
			<li class="relative border-t border-border py-3 text-subhead">
				<!-- A name too long for one line leaves the amount to the next one. -->
				<div class="flex flex-wrap items-baseline gap-x-3">
					<span class="flex min-w-0 items-baseline gap-3">{@render name(pillar)}</span>
					<span class="ml-auto shrink-0 text-right font-semibold tabular-nums">
						{#if pillar.overspent || !pillar.left}
							{@render left(pillar)}
						{:else}
							{t('%@ left', pillar.left)}
						{/if}
					</span>
				</div>
				{#if pillar.spentShare !== null}
					<div class="mt-2">{@render bar(pillar)}</div>
				{/if}
				<div
					class="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-footnote text-muted-foreground tabular-nums"
				>
					{#if pillar.spent}<span>{t('%@ spent', pillar.spent)}</span>{/if}
					{#if pillar.planned}<span>{t('%@ planned', pillar.planned)}</span>{/if}
					{#if pillar.target}
						<span>{t('%@ goal', pillar.target)}</span>
					{:else if !goalsUnknown}
						<span>{t('No goal set')}</span>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</section>

<style>
	.pillar-square {
		width: 0.625rem;
		height: 0.625rem;
		flex: none;
		border-radius: 0.1875rem;
	}
	.pillar-name {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.pillar-bar {
		width: 100%;
		height: 0.375rem;
		overflow: hidden;
		border-radius: 999px;
		background: color-mix(in srgb, var(--foreground) 8%, transparent);
	}
	.pillar-bar > div {
		height: 100%;
		border-radius: 999px;
	}
	.pillar-table td {
		padding-block: var(--space-3);
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.pillar-table td:not(:last-child) {
		padding-left: var(--space-4);
	}
	/* A containing block for the stretched link of the name. Not every WebKit has
	   taken `position: relative` on a table row, so the transform asks as well. */
	.pillar-row {
		position: relative;
		transform: translate(0, 0);
	}
	.pillar-row:hover {
		background: var(--accent);
	}
</style>
