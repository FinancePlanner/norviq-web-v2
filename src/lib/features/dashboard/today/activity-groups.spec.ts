import { describe, expect, it } from 'vitest';
import { translator } from '#lib/i18n/index.js';
import { activityDomainLabel, groupActivity } from './activity-groups.js';
import { mapActivities, type UserActivity } from '../activity/mappers.js';

const t = translator('en');
const pt = translator('pt-PT');

function act(type: UserActivity['type'], createdAt: string, amount = 10): UserActivity {
	return {
		id: createdAt + type,
		userId: 'u',
		type,
		title: 'Bought AAPL',
		subtitle: '',
		amount,
		isGrowth: false,
		symbol: '',
		createdAt
	};
}

const raw = [
	act('stock_added', '2026-12-02T09:00:00Z'),
	act('expense_recorded', '2026-12-02T07:00:00Z'),
	act('expense_updated', '2026-12-01T20:00:00Z'),
	act('stock_updated', '2026-11-20T10:00:00Z')
];
const rows = mapActivities(raw, {
	currency: 'EUR',
	locale: 'en',
	now: new Date('2026-12-02T12:00:00Z')
});

describe('groupActivity', () => {
	it('groups by day with Today, Yesterday and a date header, keeping feed order', () => {
		const g = groupActivity(raw, rows, '2026-12-02', t, 'en');
		expect(g.map((x) => [x.label, x.rows.length])).toEqual([
			['Today', 2],
			['Yesterday', 1],
			['Nov 20, 2026', 1]
		]);
	});

	it('translates the headers', () => {
		const g = groupActivity(raw, rows, '2026-12-02', pt, 'pt-PT');
		expect(g.slice(0, 2).map((x) => x.label)).toEqual(['Hoje', 'Ontem']);
	});

	it('keeps the mapper amounts and attaches a real domain label', () => {
		const g = groupActivity(raw, rows, '2026-12-02', t, 'en');
		expect(g[0].rows.map((r) => r.domainLabel)).toEqual(['Investments', 'Spending']);
		expect(g[0].rows[1].amount).toBe(rows[1].amount);
		expect(g[0].rows[1].amount).toContain('−');
	});

	it('is empty for no activity, and puts a time-less event under the previous day', () => {
		expect(groupActivity([], [], '2026-12-02', t, 'en')).toEqual([]);
		const odd = [raw[0], { ...raw[1], createdAt: '' }];
		const g = groupActivity(
			odd,
			mapActivities(odd, { currency: 'EUR', locale: 'en', now: new Date() }),
			'2026-12-02',
			t,
			'en'
		);
		expect(g).toHaveLength(1);
		expect(g[0].rows).toHaveLength(2);
	});
});

describe('activityDomainLabel', () => {
	it.each([
		['stock_added', 'Investments'],
		['stock_updated', 'Investments'],
		['expense_recorded', 'Spending'],
		['expense_updated', 'Spending']
	] as const)('%s is %s', (type, label) => {
		expect(activityDomainLabel(type, t)).toBe(label);
	});
});
