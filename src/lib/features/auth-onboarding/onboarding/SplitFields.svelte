<script lang="ts">
	// How the pay is split: a percentage and its amount for each part, and what is left of it.
	import { untrack } from 'svelte';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { exactMoney, plainPercent } from '#lib/money.js';
	import { PILLARS, amountsOf, readShare, splitOf, type Pillar } from './budget.js';

	interface Props {
		pay: number;
		currency: string;
		shares: Record<Pillar, string>;
		/** It was sent like this, and it is not a split. */
		refused: boolean;
	}
	let { pay, currency, shares = $bindable(), refused }: Props = $props();

	const id = $props.id();
	const text: Record<Pillar, { label: string; hint: string }> = {
		fundamentals: { label: t('Fundamentals'), hint: t('Rent, groceries, utilities') },
		futureYou: { label: t('Future you'), hint: t('Savings, investing, paying off debt') },
		fun: { label: t('Fun'), hint: t('Dining, travel, hobbies') }
	};
	const cash = (value: number) => exactMoney(value, currency, locale());

	const read = $derived(PILLARS.map((pillar) => readShare(shares[pillar])));
	const amounts = $derived(amountsOf(pay, read, currency));
	const total = $derived.by(() => {
		const { kind, percent } = splitOf(read);
		const share = plainPercent(percent, locale());
		if (kind === 'unreadable') return t('Enter valid percentage splits for each pillar.');
		if (kind === 'left') return t('%@ is still left to split.', share);
		return kind === 'over'
			? t('That is %@ too much.', share)
			: t('All of your %@ is split.', cash(pay));
	});
	// Announced after a pause, not with every key. While refused, the alert does it.
	let said = $state(untrack(() => (refused ? '' : total)));
	$effect(() => {
		if (refused) {
			said = '';
			return;
		}
		const next = total;
		const pause = setTimeout(() => (said = next), 600);
		return () => clearTimeout(pause);
	});
</script>

<ul>
	{#each PILLARS as pillar, i (pillar)}
		<li>
			<div>
				<label for="{id}-{pillar}">{text[pillar].label}</label>
				<small id="{id}-{pillar}-hint">{text[pillar].hint}</small>
			</div>
			<div class="share">
				<span>
					<input
						id="{id}-{pillar}"
						name="share_{pillar}"
						inputmode="decimal"
						autocomplete="off"
						aria-invalid={refused || undefined}
						aria-describedby="{id}-unit {id}-{pillar}-hint {id}-{pillar}-amount {id}-total"
						bind:value={shares[pillar]}
					/>
					<span id={i === 0 ? `${id}-unit` : undefined}>%</span>
				</span>
				<small id="{id}-{pillar}-amount">{read[i] ? cash(amounts[i] ?? 0) : ''}</small>
			</div>
		</li>
	{/each}
</ul>
{#if refused}
	<p class="problem" id="{id}-total" role="alert">{total}</p>
{:else}
	<!-- Hidden from screen readers, which find it in the status and beside each field. -->
	<p id="{id}-total" aria-hidden="true">{total}</p>
{/if}
<div class="sr-only" role="status">{said}</div>

<style>
	ul {
		margin: 0;
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--color-card-bg);
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding-block: 0.875rem;
	}
	li + li {
		border-top: 1px solid var(--border);
	}
	li > div {
		min-width: 0;
	}
	label {
		display: block;
		font-size: var(--text-body);
		font-weight: 600;
		line-height: var(--text-body--line-height);
	}
	small {
		display: block;
		margin-top: 0.125rem;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
	}
	.share {
		flex: none;
		text-align: end;
	}
	.share > span {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-1);
		font-size: var(--text-body);
	}
	/* Keeps its line, so that nothing moves when the first percentage is typed. */
	.share small {
		min-height: var(--text-subhead--line-height);
		margin-top: var(--space-1);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	input {
		width: 4rem;
		height: 2.75rem;
		padding-inline: 0.625rem;
		border: 1.5px solid var(--color-border-control);
		border-radius: 0.625rem;
		background: var(--color-card-bg);
		color: var(--foreground);
		font-size: var(--text-body);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
	input:focus-visible {
		border-color: var(--color-tint);
		outline: 2px solid var(--color-tint);
		outline-offset: 2px;
		box-shadow: none;
	}
	input[aria-invalid] {
		border-color: var(--color-loss);
	}
	p {
		margin: calc(-1 * var(--space-2)) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
		font-variant-numeric: tabular-nums;
	}
	.problem {
		color: var(--color-loss);
	}
</style>
