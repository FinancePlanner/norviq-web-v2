<script lang="ts">
	// The quiet way past a question, a form of its own.
	import { t } from '#lib/i18n/context.svelte.js';

	let { step }: { step: 'questions' | 'budget' } = $props();
</script>

<form method="POST" action="/onboarding/skip">
	<input type="hidden" name="step" value={step} />
	<button>{t('Skip for now')}</button>
</form>

<style>
	form {
		display: grid;
		justify-items: center;
	}
	button {
		min-height: 2.75rem;
		padding-inline: var(--space-4);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	button:hover {
		text-decoration: underline;
	}
</style>
