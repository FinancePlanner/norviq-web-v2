<script lang="ts">
	// Asks a member whose receipt is not in USD, but whose budget is, which currency
	// they budget in: budgets made without one are stored in USD. Yes changes the
	// budget (POST /expenses/budget-currency) and fills in the receipt's total.
	import { tick } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';
	import type { BudgetQuestion, ExpenseFields } from './expenses/expense-fields.svelte.js';
	import { answerBudgetQuestion } from './receipt-fill.js';

	interface Props {
		fields: ExpenseFields;
		question: BudgetQuestion;
		/** A scan is running, so the question may be about to change. */
		disabled: boolean;
		/** The answer is being saved. */
		saving: boolean;
		/** The amount field, which gets the focus after an answer. */
		amountID: string;
	}

	let { fields, question, disabled, saving = $bindable(), amountID }: Props = $props();
	let failed = $state(false);

	/** "2027-05": "May 2027", "maio de 2027". Not digest's monthLabel: it would add to that page. */
	const monthLabel = (month: string) =>
		new Date(month).toLocaleDateString(locale(), {
			month: 'long',
			year: 'numeric',
			timeZone: 'UTC'
		});

	async function answer(yes: boolean) {
		if (saving) return;
		const from = document.activeElement;
		if (yes && !(await save())) return;
		// Not when the user went on to another field while the answer was saved.
		const stayed = document.activeElement === from;
		answerBudgetQuestion(fields, yes);
		await tick();
		if (stayed) document.getElementById(amountID)?.focus();
	}

	async function save(): Promise<boolean> {
		const { month, currency } = question;
		saving = true;
		failed = false;
		try {
			const res = await fetch('/expenses/budget-currency', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ month, currency }),
				signal: AbortSignal.timeout(5000)
			});
			// Not res.ok: an expired session ends at the login page, which answers 200.
			failed = res.status !== 204;
		} catch {
			failed = true;
		} finally {
			saving = false;
		}
		fields.budgetUnsure = failed;
		if (failed) return false;
		// The page behind the form still shows the old currency.
		void refreshAll();
		return true;
	}
</script>

<div
	class="mt-3 text-sm"
	role="group"
	aria-labelledby="{amountID}-question"
	aria-describedby="{amountID}-yes"
>
	<div role="alert">
		<p id="{amountID}-question" class="font-semibold">
			{t('Is your budget in %@?', question.currency)}
		</p>
		<div id="{amountID}-yes" class="text-muted-foreground">
			{#if question.latest}
				<p>
					{t('Yes changes your latest budget, for %@.', monthLabel(question.latest))}
				</p>
			{/if}
			<p>{t('Your budget amounts stay the same.')}</p>
			<p>{t('You can change this later in Budget, under Edit salary and pillar targets.')}</p>
		</div>
	</div>
	<div class="mt-2 flex gap-3">
		<SecondaryButton {disabled} aria-disabled={saving} onclick={() => answer(true)}
			>{t('Yes')}</SecondaryButton
		>
		<SecondaryButton {disabled} aria-disabled={saving} onclick={() => answer(false)}
			>{t('No')}</SecondaryButton
		>
	</div>
	{#if failed}
		<p class="mt-2 text-danger" role="alert">
			{t('Couldn’t change your budget’s currency. Try again.')}
		</p>
	{/if}
</div>
