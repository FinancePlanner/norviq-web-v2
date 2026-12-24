<script lang="ts">
	// assistant.PendingAction plus what replaced it: Go's confirm/cancel
	// buttons hx-posted and swapped #assistant-action-{id} with the answer
	// (ActionResult, WatchResult, or a WatchCard carrying an error). Here the
	// same routes answer with an ActionOutcome and this slot re-renders.
	// A WatchResult's reply joins the transcript through `onreply` (Go's
	// hx-swap-oob="beforeend:#assistant-transcript").
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import Icon from '#lib/components/norviq/tui/Icon.svelte';
	import type { ActionOutcome, ActionRow, MessageRow } from '../types.js';
	import { PLAN_NOT_CONFIRMED } from '../stream.js';
	import { settleConfirmOutcome, TRADES_UNCONFIRMED } from '../trades.js';
	import TradesCard from './TradesCard.svelte';
	import WatchCard from './WatchCard.svelte';

	let {
		action,
		onreply,
		loadCard
	}: {
		action: ActionRow;
		onreply: (message: MessageRow) => void;
		/** Test seam: how the holdings card and its helpers are fetched. */
		loadCard?: () => ReturnType<typeof loadHoldings>;
	} = $props();

	// The holdings card and its helpers load only when a holdings action renders,
	// so they stay out of the always-mounted Quick Q chunk.
	const loadHoldings = () =>
		Promise.all([import('./HoldingsCard.svelte'), import('../holdings.js')]);

	let outcome = $state<ActionOutcome | null>(null);
	let busy = $state(false);
	/** A confirm was sent from this card: a later 409 may mean that save went through. */
	let attempted = false;

	/**
	 * The trades and holdings cards post their reviewed rows as JSON; cancel
	 * carries nothing. `copy` is the card's own wording for a failed answer.
	 */
	async function answerTrades(
		verb: 'confirm' | 'cancel',
		rows?: unknown,
		copy?: { expired: string; maybeSaved: string; retry: string }
	) {
		busy = true;
		const hadEarlierAttempt = verb === 'confirm' && attempted;
		if (verb === 'confirm') attempted = true;
		try {
			const res = await fetch(`/assistant/actions/${action.id}/${verb}`, {
				method: 'POST',
				body: rows === undefined ? new URLSearchParams() : JSON.stringify(rows),
				headers:
					rows === undefined
						? { Accept: 'application/json' }
						: { Accept: 'application/json', 'Content-Type': 'application/json' }
			});
			if (res.status === 402) {
				// requireFeature answers 402 for a plan without this, and also when the plan
				// lookup fails, so a Pro user can land here: say neither.
				outcome = {
					kind: 'tradesError',
					id: action.id,
					message: PLAN_NOT_CONFIRMED,
					rowErrors: []
				};
				return;
			}
			if (!res.ok) throw new Error(String(res.status));
			outcome = settleConfirmOutcome(
				(await res.json()) as ActionOutcome,
				hadEarlierAttempt,
				action.expiresAt,
				Date.now(),
				copy
			);
		} catch (err) {
			// Keep the card, and say so: a silent failure reads as a dead button. A
			// confirm that never got an answer may still have saved.
			const status = Number(err instanceof Error ? err.message : NaN);
			const refused = verb === 'cancel' || (status >= 400 && status < 500);
			outcome = {
				kind: 'tradesError',
				id: action.id,
				message: refused
					? verb === 'confirm' && copy
						? copy.retry
						: t('That did not go through. Try again.')
					: TRADES_UNCONFIRMED,
				rowErrors: []
			};
		} finally {
			busy = false;
		}
	}

	async function answer(verb: 'confirm' | 'cancel', watch: ActionRow['watch']) {
		const body = new URLSearchParams();
		if (watch) {
			body.set('kind', 'watch');
			body.set('title', watch.title);
			body.set('schedule', watch.scheduleHuman);
			body.set('spec', watch.spec);
			busy = true;
		}
		try {
			const res = await fetch(`/assistant/actions/${action.id}/${verb}`, {
				method: 'POST',
				body,
				headers: { Accept: 'application/json' }
			});
			// htmx swapped nothing on an error response; neither do we.
			if (!res.ok) return;
			const next = (await res.json()) as ActionOutcome;
			outcome = next;
			if (next.kind === 'watchResult' && next.vm.reply) onreply(next.vm.reply);
		} catch {
			/* unchanged */
		} finally {
			busy = false;
		}
	}
</script>

{#if outcome?.kind === 'result'}
	<div id={'assistant-action-' + outcome.vm.id} class="assistant-action">
		<p class="assistant-kicker">
			{#if outcome.vm.success}
				<span>{t('Applied')}</span>
			{:else}
				<span>{t('Not applied')}</span>
			{/if}
		</p>
		<p class="mt-2 text-sm font-semibold">{tLabel(outcome.vm.message)}</p>
	</div>
{:else if outcome?.kind === 'watchResult'}
	{@const vm = outcome.vm}
	<div
		id={'assistant-action-' + vm.id}
		class="assistant-action muse-watch-card"
		data-watch-card
		data-watch-state={vm.state}
	>
		<p class="muse-watch-kicker">{t('Standing task')}</p>
		{#if vm.title !== ''}
			<p class="muse-watch-title">{vm.title}</p>
		{/if}
		<p class="muse-watch-outcome">
			{#if vm.state === 'confirmed' || vm.state === 'existing'}
				<span class="muse-watch-icon" aria-hidden="true">
					<Icon name="circle-check" class="size-4" />
				</span>
			{/if}
			<span>{tLabel(vm.message)}</span>
		</p>
	</div>
{:else if outcome?.kind === 'watchCard'}
	{@const card = outcome}
	<WatchCard
		actionID={card.id}
		watch={card.watch}
		errorMessage={card.error}
		{busy}
		onanswer={(verb) => answer(verb, card.watch)}
	/>
{:else if outcome?.kind === 'tradesExpired'}
	<div id={'assistant-action-' + outcome.id} class="assistant-action">
		<p class="assistant-kicker"><span>{t('Not applied')}</span></p>
		<p class="mt-2 text-sm font-semibold">{tLabel(outcome.message)}</p>
	</div>
{:else if action.trades}
	<TradesCard
		actionID={action.id}
		summary={action.summary}
		expiresAt={action.expiresAt}
		trades={action.trades}
		lists={action.portfolioLists}
		{busy}
		error={outcome?.kind === 'tradesError' ? outcome : null}
		onsave={(body) => answerTrades('confirm', body)}
		oncancel={() => answerTrades('cancel')}
	/>
{:else if action.holdings}
	{@const holdings = action.holdings}
	{#await (loadCard ?? loadHoldings)() then [card, h]}
		{@const copy = {
			expired: h.HOLDINGS_EXPIRED,
			maybeSaved: h.HOLDINGS_MAYBE_SAVED,
			retry: h.HOLDINGS_FALLBACK
		}}
		<card.default
			actionID={action.id}
			summary={action.summary}
			expiresAt={action.expiresAt}
			{holdings}
			lists={action.portfolioLists}
			{busy}
			error={outcome?.kind === 'tradesError' ? outcome : null}
			onsave={(body: unknown) => answerTrades('confirm', body, copy)}
			oncancel={() => answerTrades('cancel', undefined, copy)}
		/>
	{:catch}
		<div id={'assistant-action-' + action.id} class="assistant-action">
			<p class="assistant-kicker"><span>{t('Not loaded')}</span></p>
			<p class="mt-2 text-sm font-semibold">
				{t("Couldn't load this card. Reload the page to review it.")}
			</p>
		</div>
	{/await}
{:else if action.watch}
	{@const watch = action.watch}
	<WatchCard actionID={action.id} {watch} {busy} onanswer={(verb) => answer(verb, watch)} />
{:else}
	<div id={'assistant-action-' + action.id} class="assistant-action">
		<p class="assistant-kicker">{t('Confirmation required')}</p>
		<p class="mt-2 text-sm font-semibold">{action.summary}</p>
		<p class="mt-1 text-xs text-muted-foreground">{t('Expires %@', action.expiresAt)}</p>
		<div class="assistant-action-controls">
			<NativeButton class="assistant-confirm" onclick={() => answer('confirm', null)}
				>{t('Confirm')}</NativeButton
			>
			<NativeButton class="assistant-cancel" onclick={() => answer('cancel', null)}
				>{t('Cancel')}</NativeButton
			>
		</div>
	</div>
{/if}
