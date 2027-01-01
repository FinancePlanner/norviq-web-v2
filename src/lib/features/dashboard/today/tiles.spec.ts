import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => void>() }));

import SpendingTile from './SpendingTile.svelte';
import GoalsTile from './GoalsTile.svelte';
import type { GoalsTileVM, SpendingVM } from './types.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- one helper for components with different props
const html = (C: any, props: Record<string, unknown>) => render(C, { props }).body;

beforeEach(() => {
	state.page.data.locale = 'en';
});

const spendingBase: SpendingVM = {
	state: 'ok',
	currency: 'EUR',
	spent: 1587,
	planned: 2000,
	remaining: 413,
	daysLeft: 11,
	dailyAllowance: 37.55,
	month: '2026-11'
};

describe('SpendingTile', () => {
	it('no-budget: a set-budget link and never "0% of"', () => {
		const out = html(SpendingTile, {
			vm: { ...spendingBase, state: 'no-budget', spent: 0, planned: 0, remaining: 0 }
		});
		expect(out).toMatch(/<a[^>]*href="\/expenses"[^>]*>\s*Set your November budget/);
		expect(out).not.toContain('0% of');
	});

	it('ok: spent of planned, left, and the daily allowance', () => {
		const out = html(SpendingTile, { vm: spendingBase });
		expect(out).toContain('€1,587.00 of €2,000.00');
		expect(out).toContain('€413.00 left');
		expect(out).toContain('11 days · €37.55/day');
	});

	it('over budget says over, not a negative left', () => {
		const out = html(SpendingTile, {
			vm: { ...spendingBase, spent: 2100, remaining: -100, dailyAllowance: null }
		});
		expect(out).toContain('€100.00 over');
		expect(out).not.toContain(' left<');
	});

	it('error: a retry alert', () => {
		const out = html(SpendingTile, { vm: { ...spendingBase, state: 'error' } });
		expect(out).toContain('role="alert"');
	});

	it('nothing planned: what was spent, without a bar, a rest or “over”', () => {
		const out = html(SpendingTile, {
			vm: { ...spendingBase, spent: 90, planned: 0, remaining: -90, dailyAllowance: null }
		});
		expect(out).toContain('€90.00');
		expect(out).toContain('Nothing planned yet');
		expect(out).not.toContain('progressbar');
		expect(out).not.toMatch(/over|left<|Set your/);
	});

	it('used up: what Budget says, with the plans and no retry', () => {
		const out = html(SpendingTile, {
			vm: { ...spendingBase, state: 'used-up', usedUp: 'They are used up.' }
		});
		expect(out).toContain('They are used up.');
		expect(out).toMatch(/<a[^>]*href="\/settings\/subscription"[^>]*>See plans<\/a>/);
		expect(out).not.toMatch(/role="alert"|Try again|<button/);
	});
});

const goalsBase: GoalsTileVM = {
	state: 'ok',
	active: 3,
	behind: 1,
	rows: [
		{ id: 'g1', title: 'House', fraction: 0.4333333333333333, driftState: 'behind' },
		{ id: 'g2', title: 'Car', fraction: 0.8, driftState: 'on_track' }
	]
};

describe('GoalsTile', () => {
	it('empty: says so and links to /goals', () => {
		const out = html(GoalsTile, { vm: { ...goalsBase, state: 'empty', active: 0, rows: [] } });
		expect(out).toContain('No goals yet');
		expect(out).toMatch(/<a[^>]*href="\/goals"/);
	});

	it('ok: counts, rows, warning only on behind', () => {
		const out = html(GoalsTile, { vm: goalsBase });
		expect(out).toContain('3 active, 1 behind');
		expect(out).toContain('House');
		expect(out).toContain('Car');
		expect(out.match(/goal-behind/g)).toHaveLength(1);
		expect(out).toMatch(/<a[^>]*href="\/goals\/g1"[^>]*>House</);
		expect(out).toMatch(/<a[^>]*href="\/goals\/g2"[^>]*>Car</);
	});

	it('prints the 0–1 fraction as a whole percent', () => {
		const out = html(GoalsTile, { vm: goalsBase });
		expect(out).toContain('43%');
		expect(out).toContain('80%');
		expect(out).not.toContain('0.43');
	});

	it('error: a retry alert', () => {
		expect(html(GoalsTile, { vm: { ...goalsBase, state: 'error' } })).toContain('role="alert"');
	});
});
