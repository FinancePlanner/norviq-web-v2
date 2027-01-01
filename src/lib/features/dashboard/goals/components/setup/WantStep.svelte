<script lang="ts">
	// Set-up: the goals that are there, and the names of new ones. A name is saved as a goal once it
	// has a price.
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT, MAX_NAME } from '../../goal-form.js';
	import { sharing } from '../../plan-state.js';
	import { problemText, whyLeftOut } from '../../plan-text.js';
	import type { MoneyPlan } from '../../plan-types.js';
	import { createSender } from '../../sender.svelte.js';
	import type { NewGoal } from '../../setup.js';
	import FormRow from '../FormRow.svelte';
	import ParkedGoals from '../ParkedGoals.svelte';

	interface Props {
		plan: MoneyPlan;
		/** The plan is from before: it could not be loaded again. */
		old: boolean;
		/** The savings goals with interest, null when they could not be loaded. */
		earning: string[] | null;
		/** The free limit of active goals. Null without one, and when it is not known. */
		limit: number | null;
		/** What was not taken yet. */
		offers: { fund: boolean; debt: boolean };
		/** The ones that the plan does not have. One that is saved `says` so. */
		names: (NewGoal & { says?: string })[];
		onadd: (kind: NewGoal['kind'], name: string) => void;
		onremove: (key: string) => void;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		onnext: () => void;
	}
	let { plan, old, earning, limit, offers, names, onadd, onremove, onanswer, onnext }: Props =
		$props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.statusUnsure);
	/** What was parked or made active. */
	let done = $state('');
	let line: HTMLElement;
	const send = sender.submit({
		settled: (answer) => {
			done = String(answer.done ?? '');
			void tick().then(() => line.focus());
		}
	});

	/** The last press. Once the plan shows it, the goal's button does the opposite. */
	let asked = $state.raw({ id: '', parked: false });
	const isDone = $derived(
		(asked.parked ? plan.parked : [...plan.goals, ...plan.leftOut]).some(
			(goal) => goal.id === asked.id
		)
	);

	const submit: SubmitFunction = (input) => {
		if (!sender.busy) {
			done = '';
			asked = {
				id: String(input.formData.get('goalId')),
				parked: input.formData.get('status') === 'paused'
			};
		}
		return send(input);
	};

	const intro = $derived.by(() => {
		if (limit === null) return t('Pick what you want now. The rest can wait, parked.');
		return limit === 1
			? t('Free includes 1 active goal. The rest can wait, parked.')
			: t('Free includes %@ active goals. The rest can wait, parked.', limit);
	});

	const place = (n: number) =>
		[t('First'), t('Second'), t('Third'), t('Fourth'), t('Fifth')][n - 1] ?? t('Number %@', n);
	const active = $derived.by(() => {
		const shares = plan.fundingOrder === 'nearest_first' ? sharing(plan, earning) : null;
		// With a goal that gets its amount before the others, their dates are not the whole order.
		const turns = shares?.first.length === 0 ? shares.others : [];
		return [
			...plan.goals.map((goal) => {
				const turn = turns.indexOf(goal.id) + 1;
				const says = goal.complete ? t('Done') : turn > 0 ? place(turn) : '';
				return { id: goal.id, name: goal.name, says };
			}),
			...plan.leftOut.map((goal) => ({
				id: goal.id,
				name: goal.name,
				says: whyLeftOut(plan, goal.id)
			}))
		];
	});

	let typed = $state('');
	let nameless = $state(false);
	/** The name that was added last. */
	let added = $state.raw<NewGoal | null>(null);
	const field = () => document.getElementById(`${id}-name`);
	const row = (key: string) => document.getElementById(`${id}-${key}`);

	function addTyped() {
		const name = typed.trim();
		if (name !== '') onadd('goal', name);
		typed = '';
		return name;
	}
	async function add(event: SubmitEvent) {
		event.preventDefault();
		nameless = addTyped() === '';
		added = null;
		if (nameless) return field()?.focus();
		await tick();
		added = names.at(-1) ?? null;
	}
	/** The button that was pressed goes away. */
	async function offer(kind: 'emergency' | 'debt', name: string) {
		onadd(kind, name);
		await tick();
		row(names.at(-1)!.key)?.focus();
	}
	async function remove(key: string) {
		const at = names.findIndex((one) => one.key === key);
		if (added?.key === key) added = null;
		onremove(key);
		await tick();
		const next = names[at] ?? names.at(-1);
		(next ? row(next.key) : field())?.focus();
	}
	function goOn() {
		addTyped();
		onnext();
	}
</script>

<p class="intro">{intro}</p>
<div class="line" role="status" tabindex="-1" bind:this={line}>
	{#if done}<p class="done">{tLabel(done)}</p>{/if}
</div>

{#if active.length + names.length > 0}
	<ul aria-label={t('Goals')}>
		{#each active as goal (goal.id)}
			<li>
				<div>
					<strong>{goal.name}</strong>
					{#if goal.says}<span>{goal.says}</span>{/if}
				</div>
				<div class="actions">
					<form method="POST" action="?/status" use:enhance={submit}>
						<input type="hidden" name="goalId" value={goal.id} />
						<input type="hidden" name="status" value="paused" />
						<button aria-label="{t('Park')}: {goal.name}" aria-disabled={sender.busy}
							>{t('Park')}</button
						>
					</form>
					<a href="/goals/{goal.id}" aria-label="{t('Edit')}: {goal.name}">{t('Edit')}</a>
				</div>
			</li>
		{/each}
		{#each names as { key, name, says } (key)}
			<li id="{id}-{key}" tabindex="-1">
				<div>
					<strong>{name}</strong>
					{#if says}<span>{says}</span>{/if}
				</div>
				{#if !says}<button
						type="button"
						aria-label="{t('Remove')}: {name}"
						onclick={() => remove(key)}>{t('Remove')}</button
					>{/if}
			</li>
		{/each}
	</ul>
{/if}

<div class="sr-only" role="status">
	<!-- The same name again is a new line, so that it is announced again. -->
	{#key added}{#if added}<p>{t('%@ is added.', added.name)}</p>{/if}{/key}
</div>
<form class="add" onsubmit={add}>
	<FormRow id="{id}-name" label={t('New goal')} problem={nameless ? t('Enter a name.') : ''}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				maxlength={MAX_NAME}
				autocomplete="off"
				bind:value={typed}
				oninput={() => (nameless = false)}
			/>
		{/snippet}
	</FormRow>
	<NorviqButton kind="secondary" submit class="min-h-12">{t('Add')}</NorviqButton>
</form>

{#if sender.problem && !isDone}
	<p class="problem" role="alert">{problemText(sender.problem, !old)}</p>
{/if}
{#if plan.parked.length > 0}<ParkedGoals goals={plan.parked} {submit} />{/if}

{#if offers.fund || offers.debt}
	<section aria-label={offers.fund ? t('Three months of costs saved?') : t('Add a debt')}>
		{#if offers.fund}<h3>{t('Three months of costs saved?')}</h3>{/if}
		<p>
			{offers.fund
				? t('An emergency fund, or a card with high interest, usually comes first.')
				: t('A card with high interest usually comes first.')}
		</p>
		{#if offers.fund}
			<button type="button" class="gold" onclick={() => offer('emergency', t('Emergency fund'))}
				>{t('Add emergency fund')}</button
			>
		{/if}
		{#if offers.debt}
			<button type="button" class="gold" onclick={() => offer('debt', t('A debt'))}
				>{t('Add a debt')}</button
			>
		{/if}
	</section>
{/if}

<NorviqButton kind="primary" class="min-h-12" onclick={goOn}>{t('Continue')}</NorviqButton>

<style>
	p {
		margin: 0;
	}
	.intro,
	section p,
	li span {
		color: var(--muted-foreground);
	}
	.line:empty {
		display: none;
	}
	.line:focus,
	li:focus {
		outline: none;
	}
	.done,
	ul,
	section {
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--color-card-bg);
	}
	.done {
		padding: var(--space-3) var(--space-4);
		font-size: var(--text-subhead);
	}
	ul {
		margin: 0;
		padding: 0 var(--space-4);
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	/* A name that does not fit beside the actions gets its own line. */
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-2);
		padding-block: var(--space-2);
	}
	li + li {
		border-top: 1px solid var(--hairline);
	}
	li > div {
		display: grid;
		flex: 1 1 auto;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	li > .actions {
		display: flex;
		flex: none;
		gap: var(--space-2);
	}
	li > :is(.actions, button) {
		margin-inline-start: auto;
	}
	strong {
		font-size: var(--text-body);
		font-weight: 600;
	}
	li span {
		font-size: var(--text-footnote);
	}
	li :is(a, button),
	.gold {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding-inline: var(--space-2);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	:is(li a, li button, .gold):hover {
		text-decoration: underline;
	}
	.gold {
		margin-inline: calc(-1 * var(--space-2)) var(--space-4);
		color: var(--color-tint);
	}
	.add {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--space-3);
		font-size: var(--text-subhead);
	}
	section {
		padding: var(--space-4);
	}
	h3 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-body);
		font-weight: 600;
	}
	section p {
		font-size: var(--text-footnote);
	}
	.problem {
		color: var(--color-loss);
		font-size: var(--text-subhead);
	}
</style>
