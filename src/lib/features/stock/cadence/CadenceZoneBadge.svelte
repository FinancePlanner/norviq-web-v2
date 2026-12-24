<script lang="ts">
	// A zone chip: the zone word in the text ink on a 12% fill of the zone
	// colour, led by a dot of that colour. Chip text stays in the text ink
	// because six zone colours cannot all pass 4.5:1 as text.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { zoneStyle } from './model.js';
	import type { CadenceZoneKind } from './types.js';

	let { kind }: { kind: CadenceZoneKind } = $props();
	const style = $derived(zoneStyle(kind));
</script>

<span class="cadence-badge" style:--zone="var({style.cssVar})">
	<span class="cadence-dot" aria-hidden="true"></span>
	<span class="sr-only">{t('Zone:')} </span>{tLabel(style.title)}
</span>

<style>
	.cadence-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.25rem 0.625rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--zone) 12%, transparent);
		color: var(--foreground);
		font-size: 0.9375rem;
		font-weight: 600;
		line-height: 1.25rem;
		white-space: nowrap;
	}
	.cadence-dot {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 999px;
		background: var(--zone);
	}
</style>
