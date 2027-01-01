<script lang="ts">
	// One pillar of the month: its figures as its row on the budget page has them,
	// and the month's expenses in it.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { goto } from '$app/navigation';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { DASH } from '#lib/format.js';

	let { data } = $props();
	const card = $derived(data.card);

	// hx-delete + hx-confirm → DELETE /expenses/{id} (owned by the planner
	// port), which answers 204 with x-redirect (Go's HX-Redirect).
	const back = $derived(`month=${data.monthQuery}&pillar=${card.key.toLowerCase()}`);
	async function deleteExpense(id: string) {
		if (!confirm(t('Delete this expense?'))) return;
		const res = await fetch(`/expenses/${id}?${back}`, { method: 'DELETE' });
		if (res.ok) await goto(res.headers.get('x-redirect') ?? location.href, { invalidateAll: true });
	}
</script>

<svelte:head>
	<title>{card.label} - Expenses - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-canvas-page expenses-category-page expenses-modern-page">
	<a href={data.backURL} class="vigil-settings-back">{t('← Back to planner')}</a>
	<vigil.ModernPageHeader title={tLabel(card.label)} subtitle={tLabel(data.monthLabel)} />
	{#if data.usedUp}
		<p class="text-subhead text-muted-foreground">
			{data.usedUp}
			<a href="/settings/subscription" class="font-semibold underline">{t('See plans')}</a>
		</p>
	{/if}
	{#if data.failures.length}
		<div class="space-y-1 text-subhead" role="alert">
			{#each data.failures as failure (failure)}<p>{failure}</p>{/each}
		</div>
	{/if}

	<section>
		<vigil.PanelHeader title={t('Pillar budget')} />
		<div class="figure-strip">
			<vigil.MetricStrip>
				{#each [[t('Goal'), card.target], [t('Planned'), card.planned], [t('Spent'), card.spent]] as [label, value] (label)}
					<vigil.Metric {label} value={value || DASH} />
				{/each}
				<vigil.Metric
					label={t('Left')}
					value={card.overspent ? t('%@ over', card.left) : card.left || DASH}
					sentiment={card.overspent ? 'negative' : ''}
				/>
			</vigil.MetricStrip>
		</div>
		{#if card.spentShare !== null}
			{@const share = t('%@%% of goal spent', card.spentShare)}
			<div class="mt-4 space-y-2 text-footnote text-muted-foreground tabular-nums">
				<div class="pillar-bar" role="img" aria-label={share}>
					<div
						style={`width: ${Math.max(0, Math.min(100, card.spentShare))}%; background: var(${card.colorVar})`}
					></div>
				</div>
				<p aria-hidden="true">{share}</p>
			</div>
		{/if}
		{#if data.note}<p class="mt-2 text-footnote text-muted-foreground">{data.note}</p>{/if}
	</section>

	<section>
		<vigil.PanelHeader title={t('Expenses in this pillar')} />
		{#if data.listNote}
			<p class="text-subhead text-muted-foreground">{data.listNote}</p>
		{/if}
		<ul>
			{#each data.expenses as row (row.id)}
				<li
					class="flex flex-wrap items-center gap-x-2 border-t border-border py-3 text-subhead md:flex-nowrap"
				>
					<div class="min-w-0 flex-1 basis-36">
						<p class="font-medium wrap-anywhere">{row.title}</p>
						<p class="text-footnote text-muted-foreground">{tLabel(row.date)}</p>
					</div>
					<p class="shrink-0 font-medium tabular-nums">{row.amount}</p>
					<div class="expense-actions">
						<a
							href={`/expenses/${row.id}/edit?on=${row.day}&${back}`}
							aria-label={t('Edit %@', row.title)}>{t('Edit')}</a
						>
						<button
							type="button"
							aria-label={t('Delete %@', row.title)}
							onclick={() => deleteExpense(row.id)}>{t('Delete')}</button
						>
					</div>
				</li>
			{/each}
		</ul>
	</section>
</div>
