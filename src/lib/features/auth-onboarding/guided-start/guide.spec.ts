import { describe, expect, it } from 'vitest';
import { STEPS, cardVisible, orderedSteps, progressOf, resolveStep } from './guide.js';

const DEFAULT = ['add_holding', 'set_budget', 'set_goal'];

describe('guided start order', () => {
	it("keeps today's order when the server sends none", () => {
		expect(STEPS).toEqual(DEFAULT);
		expect(orderedSteps(undefined)).toEqual(DEFAULT);
		expect(orderedSteps(null)).toEqual(DEFAULT);
		expect(orderedSteps([])).toEqual(DEFAULT);
		expect(progressOf(null).steps).toEqual(DEFAULT);
		expect(progressOf({ funnelCompletedAt: 'x' }).steps).toEqual(DEFAULT);
		expect(progressOf({ funnelCompletedAt: 'x' }).next).toBe('add_holding');
	});

	it('shows the steps in the order the server derived from the goal', () => {
		// A "where my money goes" goal: the budget first.
		const budgetFirst = progressOf({ guidedStartOrder: ['set_budget', 'add_holding', 'set_goal'] });
		expect(budgetFirst.steps).toEqual(['set_budget', 'add_holding', 'set_goal']);
		expect(budgetFirst.next).toBe('set_budget');

		// A long-term goal: the goal first.
		const goalFirst = progressOf({ guidedStartOrder: ['set_goal', 'add_holding', 'set_budget'] });
		expect(goalFirst.steps).toEqual(['set_goal', 'add_holding', 'set_budget']);
		expect(goalFirst.next).toBe('set_goal');

		// A portfolio goal keeps the holding first.
		expect(progressOf({ guidedStartOrder: DEFAULT }).next).toBe('add_holding');
	});

	it('next is the first step in that order that is not done', () => {
		const guidedStartOrder = ['set_budget', 'set_goal', 'add_holding'];
		expect(progressOf({ guidedStartOrder, setBudgetCompleted: true }).next).toBe('set_goal');
		expect(
			progressOf({ guidedStartOrder, setBudgetCompleted: true, setGoalCompleted: true }).next
		).toBe('add_holding');
		expect(progressOf({ guidedStartOrder, addHoldingCompleted: true }).next).toBe('set_budget');

		const done = progressOf({
			guidedStartOrder,
			addHoldingCompleted: true,
			setBudgetCompleted: true,
			setGoalCompleted: true
		});
		expect(done.next).toBe('');
		expect(done.count).toBe(3);
		expect(done.done).toEqual({ add_holding: true, set_budget: true, set_goal: true });
	});

	it('opening a finished step moves to the first open one in that order', () => {
		const p = {
			guidedStartOrder: ['set_goal', 'add_holding', 'set_budget'],
			addHoldingCompleted: true
		};
		expect(resolveStep('add_holding', p)).toBe('set_goal');
		expect(resolveStep('set_budget', p)).toBe('set_budget');
	});

	it('drops unknown ids and repeats, and appends a step the server left out', () => {
		expect(orderedSteps(['set_goal', 'connect_bank', 'set_goal'])).toEqual([
			'set_goal',
			'add_holding',
			'set_budget'
		]);
		expect(orderedSteps(['nonsense', 7, null])).toEqual(DEFAULT);
		expect(orderedSteps(['set_budget'])).toEqual(['set_budget', 'add_holding', 'set_goal']);
	});

	it('does not change when the card shows', () => {
		const p = {
			funnelCompletedAt: 'x',
			guidedStartOrder: ['set_budget', 'add_holding', 'set_goal']
		};
		expect(cardVisible(p, false)).toBe(true);
		expect(cardVisible({ ...p, guidedStartDismissedAt: 'x' }, false)).toBe(false);
	});
});
