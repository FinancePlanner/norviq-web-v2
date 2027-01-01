import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const data = {
	monthLabel: 'December 2026',
	monthQuery: '2026-12',
	drift: { snapshotID: '0a1b2c3d-1111-4222-8333-444455556666', revision: 4 },
	planItems: [
		{
			id: 'AAAAAAAA-1111-4222-8333-BBBBBBBBBBBB',
			title: 'Rent',
			pillar: 'Fun',
			planned: '$1,239.50',
			plannedValue: 1239.5,
			targetType: 'percentageIncome',
			incomePercentage: '12.55',
			thresholdOverride: '12.55',
			reallocationEligible: true
		}
	]
};

describe('bulk target editor', () => {
	it.each(['percentage', 'threshold'])('takes a stored %s with two decimals', (field) => {
		const { container } = render(Page, { data: data as never });
		const input = container.querySelector<HTMLInputElement>(`input[name^="${field}_"]`)!;
		expect(input.value).toBe('12.55');
		expect(input.validity.valid).toBe(true);
		expect([input.min, input.max]).toEqual(['0', '1000']);
		expect(container.querySelector('form')!.checkValidity()).toBe(true);
	});
});
