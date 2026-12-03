import { describe, expect, it } from 'vitest';
import { translator } from '#lib/i18n/index.js';
import { focusText } from './focus-copy.js';
import type { FocusItem } from './focus.js';

const en = translator('en');
const pt = translator('pt-PT');

const budget = (
	state: 'near' | 'over',
	spent: number,
	planned: number,
	daysLeft = 11
): FocusItem => ({
	kind: 'budget',
	key: `budget:2026-11:${state}`,
	params: { state, month: '2026-11', spent, planned, remaining: planned - spent, daysLeft }
});

describe('focusText', () => {
	it('budget near', () => {
		expect(focusText(budget('near', 1588, 2000), en, 'en', 'EUR')).toEqual({
			text: 'November budget: €412.00 left · 11 days',
			href: '/expenses'
		});
	});

	it('budget near, one day left', () => {
		expect(focusText(budget('near', 1588, 2000, 1), en, 'en', 'EUR').text).toBe(
			'November budget: €412.00 left · 1 day'
		);
	});

	it('budget over', () => {
		expect(focusText(budget('over', 2100, 2000), en, 'en', 'EUR').text).toBe(
			'November budget: €100.00 over'
		);
	});

	it('budget near in pt-PT', () => {
		expect(focusText(budget('near', 1588, 2000), pt, 'pt-PT', 'EUR')).toEqual({
			text: 'Orçamento de novembro: 412,00\u00a0€ restantes · 11 dias',
			href: '/expenses'
		});
	});

	it('goals: one and many', () => {
		const one: FocusItem = {
			kind: 'goals',
			key: 'goals-behind:g1',
			params: { count: 1, goalId: 'g1', title: 'House' }
		};
		const many: FocusItem = {
			kind: 'goals',
			key: 'goals-behind:g1,g2',
			params: { count: 2, goalId: 'g1', title: 'House' }
		};
		expect(focusText(one, en, 'en', 'EUR')).toEqual({
			text: 'House is behind plan',
			href: '/goals'
		});
		expect(focusText(many, en, 'en', 'EUR').text).toBe('2 goals behind plan');
	});

	it('rebalance: drift magnitude, one decimal, no sign', () => {
		const item = (bps: number): FocusItem => ({
			kind: 'rebalance',
			key: 'rebalance:a1',
			params: { alertId: 'a1', scopeName: 'Main', driftBasisPoints: bps, thresholdBasisPoints: 500 }
		});
		expect(focusText(item(620), en, 'en', 'EUR')).toEqual({
			text: 'Rebalance Main: 6.2% off target',
			href: '/portfolio/rebalancing'
		});
		expect(focusText(item(-620), en, 'en', 'EUR').text).toBe('Rebalance Main: 6.2% off target');
	});

	it('earnings: one and many', () => {
		const item = (symbols: string[]): FocusItem => ({
			kind: 'earnings',
			key: 'earnings:2026-12-03:x',
			params: { symbols, date: '2026-12-03' }
		});
		expect(focusText(item(['NVDA', 'AMD']), en, 'en', null)).toEqual({
			text: 'Review 2 upcoming earnings: NVDA, AMD',
			href: '/portfolio/earnings'
		});
		expect(focusText(item(['NVDA']), en, 'en', null).text).toBe('Earnings this week: NVDA');
	});

	it('setup: the guided step title and href', () => {
		const item = (step: 'add_holding' | 'set_budget' | 'set_goal'): FocusItem => ({
			kind: 'setup',
			key: `setup:${step}`,
			params: { step }
		});
		expect(focusText(item('set_budget'), en, 'en', null)).toEqual({
			text: 'Set your budget',
			href: '/expenses'
		});
		expect(focusText(item('add_holding'), en, 'en', null)).toEqual({
			text: 'Add a holding',
			href: '/portfolio'
		});
		expect(focusText(item('set_goal'), en, 'en', null).href).toBe('/goals');
	});
});
