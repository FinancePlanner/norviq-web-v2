<script lang="ts">
	// A month as planned in the budget, next to what is really left.
	import { t } from '#lib/i18n/context.svelte.js';
	import { amount } from '../plan-text.js';
	import type { ShownMonth } from '../plan-state.js';

	let { month, currency }: { month: ShownMonth; currency: string } = $props();

	const cash = (value: number) => amount(value, currency);

	const parts = $derived([
		{ key: 'fundamentals', label: t('Fundamentals'), value: month.fundamentals },
		{ key: 'fun', label: t('Fun'), value: month.fun },
		...(month.other > 0 ? [{ key: 'other', label: t('Other'), value: month.other }] : []),
		...(month.gap > 0
			? [{ key: 'gap', label: t('Yearly and unplanned costs'), value: month.gap }]
			: []),
		{ key: 'left', label: month.gap < 0 ? t('Left') : t('Really left'), value: month.left }
	]);

	const note = $derived.by(() => {
		if (month.gap === 0) return t('A normal month matches the year.');
		if (month.gap < 0)
			return month.real < 0
				? t('Over the year less is missing: %@ a month, on average.', cash(-month.real))
				: t('Over the year you keep more: %@ a month, on average.', cash(month.real));
		if (month.planned <= 0)
			return t(
				"A normal month leaves nothing. Costs that don't come every month come to %@.",
				cash(month.gap)
			);
		return month.gap > month.planned
			? t(
					"A normal month seems to leave %@. Costs that don't come every month come to %@.",
					cash(month.planned),
					cash(month.gap)
				)
			: t(
					"A normal month seems to leave %@. Costs that don't come every month take %@ of it.",
					cash(month.planned),
					cash(month.gap)
				);
	});
</script>

<div>
	<h3>{t('A typical month')}: {t('Take-home %@', cash(month.takeHome))}</h3>
	<div class="month-bar" aria-hidden="true">
		{#each parts.filter((part) => part.value > 0) as part (part.key)}
			<div class={part.key} data-part={part.key} style:flex-grow={part.value}></div>
		{/each}
	</div>
	<dl>
		{#each parts as part (part.key)}
			<div>
				<dt><span class="swatch {part.key}" aria-hidden="true"></span>{part.label}</dt>
				<dd>{cash(part.value)}</dd>
			</div>
		{/each}
	</dl>
	<p>{note}</p>
</div>

<style>
	h3 {
		margin: 0;
		font-size: var(--text-subhead);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.month-bar {
		display: flex;
		gap: 2px;
		height: 2.75rem;
		margin-top: var(--space-3);
		overflow: hidden;
		border-radius: 0.5rem;
	}
	.month-bar > div {
		flex: 0 1 0;
		min-width: 2px;
	}
	.fundamentals {
		background: var(--color-pillar-fundamentals);
	}
	.fun {
		background: var(--color-pillar-fun);
	}
	.other {
		background: var(--muted-foreground);
	}
	.gap {
		background: repeating-linear-gradient(
			135deg,
			var(--color-warning) 0 0.25rem,
			color-mix(in srgb, var(--color-warning) 15%, transparent) 0.25rem 0.5rem
		);
	}
	.left {
		background: var(--foreground);
	}
	dl {
		margin: 0 0 var(--space-3);
		font-size: var(--text-subhead);
		font-variant-numeric: tabular-nums;
	}
	dl > div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-3);
		border-bottom: 1px solid var(--hairline);
	}
	dd {
		margin: 0;
		font-weight: 600;
		white-space: nowrap;
	}
	.swatch {
		display: inline-block;
		width: 0.75rem;
		height: 0.75rem;
		margin-inline-end: 0.625rem;
		border-radius: 0.1875rem;
		vertical-align: -0.0625rem;
	}
	p {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		line-height: 1.4;
	}
</style>
