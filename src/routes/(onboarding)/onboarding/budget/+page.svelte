<script lang="ts">
	// The first budget in two questions. What was typed goes from one to the other in the form, so it
	// is never in the address and works without JavaScript too.
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import { PILLARS, readPay } from '#lib/features/auth-onboarding/onboarding/budget.js';
	import { countScreens } from '#lib/features/auth-onboarding/onboarding/count-screens.svelte.js';
	import SkipForm from '#lib/features/auth-onboarding/onboarding/SkipForm.svelte';
	import SplitFields from '#lib/features/auth-onboarding/onboarding/SplitFields.svelte';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import { sendOnce } from '#lib/features/auth-onboarding/onboarding/send.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { currencyUnit } from '#lib/money.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const id = $props.id();
	// Kept here too: the browser's own Back and Forward bring no answer with them.
	let pay = $state(untrack(() => form?.pay ?? ''));
	let shares = $state(
		untrack(() => ({ fundamentals: '', futureYou: '', fun: '', ...form?.shares }))
	);
	const currency = $derived(form?.currency || data.currency);
	const amount = $derived(readPay(pay, currency));
	// Without a pay there is nothing to split. Typing one does not go there, only an answer does.
	const screen = $derived.by(() => {
		const asked = (form ?? data).screen;
		return asked === 'split' && untrack(() => amount) !== null ? 'split' : 'pay';
	});
	countScreens(() => screen);

	/** The answer whose problem is no longer about what is in the fields. */
	let settled = $state.raw<typeof form>();
	const wrong = $derived(form && form !== settled ? form.wrong : undefined);
	const problem = $derived(form && form !== settled ? tLabel(form.problem) : '');
	const unit = $derived(currencyUnit(currency, locale()));

	const send = sendOnce(async ({ result, update }) => {
		const refused = result.type === 'failure';
		await update({ reset: false, refreshAll: false, navigate: !refused });
		await tick();
		// From the pay to the split the address may stay the same, and then nothing else does this.
		const target = refused ? 'form [aria-invalid]' : result.type === 'success' && 'h1';
		if (target) document.querySelector<HTMLElement>(target)?.focus();
	});
	const changed = () => (settled = form);

	const title = $derived(
		screen === 'pay' ? t('What do you take home each month?') : t('How do you want to split it?')
	);
</script>

<svelte:head><title>{title} - Norviq</title></svelte:head>

{#snippet kept(all: boolean)}
	<input type="hidden" name="currency" value={currency} />
	{#if all}
		{#each PILLARS as pillar (pillar)}
			<input type="hidden" name="share_{pillar}" value={shares[pillar]} />
		{/each}
	{/if}
{/snippet}

{#if screen === 'pay'}
	<StepFrame {title} lead={t('After tax. A guess is fine.')} part={3}>
		<div class="actions">
			<form method="POST" action="?step=split" use:enhance={send} oninput={changed}>
				<input type="hidden" name="at" value="pay" />
				{@render kept(true)}
				<div>
					<label for="{id}-pay">{t('Take-home pay, a month')}</label>
					<div class="pay" class:wrong={wrong === 'pay'}>
						<input
							id="{id}-pay"
							name="pay"
							inputmode="decimal"
							autocomplete="off"
							aria-invalid={wrong === 'pay' || undefined}
							aria-describedby="{id}-unit{wrong === 'pay' ? ` ${id}-problem` : ''}"
							bind:value={pay}
						/>
						<span id="{id}-unit" class:first={unit.first}>{unit.symbol}</span>
					</div>
				</div>
				{#if problem}<p id="{id}-problem" role="alert">{problem}</p>{/if}
				<SubmitButton class="min-h-12">{t('Continue')}</SubmitButton>
			</form>
			<SkipForm step="budget" />
		</div>
	</StepFrame>
{:else}
	<StepFrame
		{title}
		lead={t('There is no right answer. You can change it each month.')}
		part={3}
		backForm="{id}-back"
	>
		<form method="POST" action="?step=split" use:enhance={send} oninput={changed}>
			<input type="hidden" name="at" value="split" />
			<input type="hidden" name="pay" value={pay} />
			{@render kept(false)}
			<SplitFields pay={amount ?? 0} {currency} bind:shares refused={wrong === 'split'} />
			{#if problem}<p role="alert">{problem}</p>{/if}
			<SubmitButton class="min-h-12">{t('Continue')}</SubmitButton>
		</form>
		<!-- Its button is in the frame. In the form above it would be the one that Enter presses. -->
		<form id="{id}-back" method="POST" action="?step=pay" hidden use:enhance={send}>
			<input type="hidden" name="pay" value={pay} />
			{@render kept(true)}
		</form>
	</StepFrame>
{/if}

<style>
	.actions {
		display: grid;
		gap: var(--space-1);
	}
	form:not([hidden]) {
		display: grid;
		gap: 1.25rem;
	}
	form > :global(*) {
		min-width: 0;
	}
	label {
		display: block;
		margin-bottom: var(--space-2);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	.pay {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 4rem;
		padding-inline: var(--space-4);
		border: 1.5px solid var(--color-border-control);
		border-radius: var(--radius-control);
		background: var(--color-card-bg);
		font-size: 1.75rem;
		font-weight: 600;
		line-height: 2.25rem;
	}
	.pay:focus-within {
		border-color: var(--color-tint);
		outline: 2px solid var(--color-tint);
		outline-offset: 2px;
	}
	.wrong {
		border-color: var(--color-loss);
	}
	.pay input {
		flex: 1;
		min-width: 0;
		height: 4rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		font-variant-numeric: tabular-nums;
	}
	.pay input:focus {
		outline: none;
		box-shadow: none;
	}
	.first {
		order: -1;
	}
	p {
		margin: 0;
		color: var(--color-loss);
		font-size: var(--text-subhead);
	}
</style>
