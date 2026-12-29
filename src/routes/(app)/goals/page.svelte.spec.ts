import { afterEach, beforeEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { GoalPlan, GoalsPageViewModel } from '#lib/features/dashboard/goals/types.js';
import Page from './+page.svelte';

const goal = (id: string, name: string, status: string) =>
	({
		id,
		name,
		status,
		targetAmount: 10_000,
		targetDate: '2027-12-01',
		baseCurrency: 'EUR'
	}) as GoalPlan;
const active = {
	id: 'g1',
	goal: goal('g1', 'House', 'active'),
	progress: { currentValue: 500, percentComplete: 0.05, driftState: 'on_track' }
};
const show = (items: unknown[], paused: GoalPlan[] | null) =>
	render(Page, {
		data: {
			vm: {
				overview: {
					items,
					totalCurrentValue: 0,
					totalTargetAmount: 0,
					activeGoalCount: items.length,
					isPro: true
				},
				paused,
				templates: [],
				portfolios: [],
				selected: null,
				suggestions: [],
				notice: '',
				errorMessage: ''
			} as unknown as GoalsPageViewModel
		}
	} as never);

/** What the browser would post, caught before the form's own handler runs. */
let posted: [string, FormDataEntryValue][] = [];
const capture = (event: SubmitEvent) => {
	event.preventDefault();
	event.stopImmediatePropagation();
	posted = [...new FormData(event.target as HTMLFormElement, event.submitter)];
};
beforeEach(() => {
	posted = [];
	document.addEventListener('submit', capture, true);
});
afterEach(() => document.removeEventListener('submit', capture, true));

test('Pause selected posts the ticked goal', async () => {
	show([active], []);
	await page.getByRole('checkbox', { name: 'Select House' }).click();
	await page.getByRole('button', { name: 'Pause selected' }).click();
	expect(posted).toEqual([
		['status', 'paused'],
		['goalId', 'g1']
	]);
});

test('a paused goal stays on the page and can be activated again', async () => {
	show([active], [goal('g2', 'Car', 'paused')]);
	await expect.element(page.getByRole('heading', { name: 'Paused goals' })).toBeVisible();
	await page.getByRole('checkbox', { name: 'Select Car' }).click();
	await page.getByRole('button', { name: 'Activate selected' }).click();
	expect(posted).toEqual([
		['status', 'active'],
		['goalId', 'g2']
	]);
});

test('with every goal paused, the page does not say there are none', async () => {
	show([], [goal('g2', 'Car', 'paused')]);
	await expect.element(page.getByText('Car')).toBeVisible();
	await expect.element(page.getByText('Build your first financial plan')).not.toBeInTheDocument();
});

test('no paused goals, no paused section', async () => {
	show([active], []);
	await expect.element(page.getByText('House')).toBeVisible();
	await expect.element(page.getByText('Paused goals')).not.toBeInTheDocument();
	await expect
		.element(page.getByRole('button', { name: 'Activate selected' }))
		.not.toBeInTheDocument();
});

test('paused goals that did not load are said to be missing', async () => {
	show([], null);
	await expect
		.element(page.getByText('Could not load your paused goals. Reload to try again.'))
		.toBeVisible();
	await expect.element(page.getByText('Build your first financial plan')).not.toBeInTheDocument();
});
