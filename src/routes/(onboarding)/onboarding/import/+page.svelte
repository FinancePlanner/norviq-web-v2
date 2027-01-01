<script lang="ts">
	// How the first holdings come in.
	import { enhance } from '$app/forms';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import ChoiceList from '#lib/features/auth-onboarding/onboarding/ChoiceList.svelte';
	import { countScreens } from '#lib/features/auth-onboarding/onboarding/count-screens.svelte.js';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import {
		HOLDINGS_WAYS,
		type HoldingsWay
	} from '#lib/features/auth-onboarding/onboarding/flow.js';
	import { sendOnce } from '#lib/features/auth-onboarding/onboarding/send.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	const wayText: Record<HoldingsWay, { label: string; hint: string }> = {
		csv: { label: t('From a file'), hint: t('A CSV export from your broker') },
		manual: {
			label: t('By hand'),
			hint: t('Type a symbol, the number of shares and what you paid')
		},
		later: { label: t('Later'), hint: t('You can add holdings from Portfolio any time') }
	};
	const title = t('How do you want to add what you own?');
	const send = sendOnce();
	countScreens(() => 'holdings');
</script>

<svelte:head><title>{title} - Norviq</title></svelte:head>

<StepFrame {title} lead={t('One holding is enough to start.')} part={3}>
	{#snippet children(heading)}
		<form method="POST" use:enhance={send}>
			<ChoiceList
				name="way"
				labelledby={heading}
				options={HOLDINGS_WAYS.map((value) => ({ value, ...wayText[value] }))}
				problem={tLabel(form?.problem)}
			/>
			<SubmitButton class="min-h-12">{t('Continue')}</SubmitButton>
		</form>
	{/snippet}
</StepFrame>

<style>
	form {
		display: grid;
		gap: 1.25rem;
	}
	form > :global(*) {
		min-width: 0;
	}
</style>
