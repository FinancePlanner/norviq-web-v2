<script lang="ts">
	// intelligence.RegimeBadge(text, tone): a value the server names, such as a policy stance.
	// Never green or red: those mean direction.
	let { text, tone }: { text: string; tone: 'flat' | 'info' | 'warning' } = $props();
</script>

<span class={['nq-regime-badge', `is-${tone}`]}>{text}</span>

<style>
	.nq-regime-badge {
		display: inline-block;
		max-width: 100%;
		padding: 0.125rem 0.5rem;
		border-radius: 999px;
		font-size: 0.75rem;
		line-height: 1rem;
		font-weight: 600;
		overflow-wrap: anywhere;
		background: color-mix(in srgb, currentColor 12%, transparent);
	}
	.is-flat {
		color: var(--color-flat);
	}
	.is-info {
		color: var(--color-info);
	}
	.is-warning {
		color: var(--color-warning);
	}
</style>
