import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../routes/layout.css';
import FocusPanel from './FocusPanel.svelte';
import type { FocusInput } from './focus.js';

const empty: FocusInput = {
	budget: null,
	goals: [],
	alerts: [],
	earnings: [],
	heldSymbols: [],
	setup: { cardVisible: false, done: ['add_holding', 'set_budget', 'set_goal'] }
};
// Budget over, one goal behind, one open rebalance alert: three items.
const three: FocusInput = {
	...empty,
	budget: { spent: 2100, planned: 2000 },
	goals: [{ id: 'g1', title: 'House', driftState: 'behind' }],
	alerts: [
		{
			id: 'a1',
			scopeName: 'Main',
			driftBasisPoints: 620,
			thresholdBasisPoints: 500,
			status: 'open'
		}
	]
};

beforeEach(() => {
	localStorage.clear();
});

describe('FocusPanel', () => {
	it('renders nothing when there are no items', async () => {
		render(FocusPanel, { props: { focusInput: empty, currency: 'EUR' } });
		await expect.poll(() => document.querySelector('[data-focus-skeleton]')).toBeNull();
		expect(document.querySelector('h2')).toBeNull();
		expect(document.body.textContent).not.toContain('Your focus today');
	});

	it('shows the heading, the count and one dismiss button per item', async () => {
		render(FocusPanel, { props: { focusInput: three, currency: 'EUR' } });
		await expect.element(page.getByRole('heading', { name: /Your focus today/ })).toBeVisible();
		await expect.element(page.getByTestId('focus-count')).toHaveTextContent('3');
		const buttons = document.querySelectorAll('button[aria-label^="Dismiss: "]');
		expect(buttons).toHaveLength(3);
		expect(buttons[2].getAttribute('aria-label')).toBe('Dismiss: Rebalance Main: 6.2% off target');
	});

	it('dismissing removes the row and the dismissal is remembered', async () => {
		const first = render(FocusPanel, { props: { focusInput: three, currency: 'EUR' } });
		await expect.element(page.getByRole('heading', { name: /Your focus today/ })).toBeVisible();
		(document.querySelector('button[aria-label^="Dismiss: "]') as HTMLButtonElement).click();
		await expect.poll(() => document.querySelectorAll('li').length).toBe(2);
		first.unmount();
		render(FocusPanel, { props: { focusInput: three, currency: 'EUR' } });
		await expect.poll(() => document.querySelectorAll('li').length).toBe(2);
	});

	it('follows new focusInput props; a dismissed key stays dismissed, a changed key reappears', async () => {
		// Own ids: the module keeps dismissals from earlier tests in memory.
		const base: FocusInput = {
			...empty,
			goals: [{ id: 'fx-g1', title: 'Boat', driftState: 'behind' }],
			alerts: [
				{
					id: 'fx-a1',
					scopeName: 'Alt',
					driftBasisPoints: 700,
					thresholdBasisPoints: 500,
					status: 'open'
				}
			]
		};
		const view = render(FocusPanel, { props: { focusInput: base, currency: 'EUR' } });
		await expect.poll(() => document.querySelectorAll('li').length).toBe(2);
		(document.querySelector('button[aria-label^="Dismiss: "]') as HTMLButtonElement).click();
		await expect.poll(() => document.querySelectorAll('li').length).toBe(1);
		await view.rerender({ focusInput: base, currency: 'EUR' });
		expect(document.querySelectorAll('li')).toHaveLength(1);
		// The goals set changed, so its key is new and the item reappears.
		await view.rerender({
			focusInput: { ...base, goals: [{ id: 'fx-g2', title: 'Car', driftState: 'behind' }] },
			currency: 'EUR'
		});
		await expect.poll(() => document.querySelectorAll('li').length).toBe(2);
		// The alert went away: only the new goal is left.
		await view.rerender({
			focusInput: {
				...base,
				alerts: [],
				goals: [{ id: 'fx-g2', title: 'Car', driftState: 'behind' }]
			},
			currency: 'EUR'
		});
		await expect.poll(() => document.querySelectorAll('li').length).toBe(1);
	});
});
