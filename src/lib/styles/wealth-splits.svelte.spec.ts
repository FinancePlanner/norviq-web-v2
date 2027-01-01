import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../routes/layout.css';
import Portfolios from '../../routes/(app)/portfolios/+page.svelte';
import Activity from '../../routes/(app)/dashboard/activity/+page.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	await page.viewport(innerWidth, innerHeight);
});

const below = (upper: string, lower: string) =>
	Math.round(
		document.querySelector(lower)!.getBoundingClientRect().top -
			document.querySelector(upper)!.getBoundingClientRect().bottom
	);

describe('two columns on a phone', () => {
	it('keep the portfolio list and the new portfolio form apart', async () => {
		await page.viewport(390, 844);
		render(Portfolios, {
			props: {
				data: {
					portfolios: [],
					selected: null,
					cash: [],
					members: [],
					invitations: [],
					pilotFollows: [],
					pilotsEnabled: false,
					isPro: false,
					notice: '',
					error: ''
				},
				form: null,
				params: {}
			} as never
		});
		await expect.element(page.getByText('New portfolio')).toBeVisible();
		expect(below('.vigil-command-split-main', '.vigil-command-split-aside')).toBe(16);
	});

	it('put one card gap between the cards beside the timeline', async () => {
		await page.viewport(1440, 900);
		render(Activity, {
			props: {
				data: {
					vm: {
						activitiesError: true,
						activities: [],
						financialHealth: {
							score: 40,
							scoreText: '40',
							tone: 'fair',
							summaryText: 'Needs Attention'
						},
						recentSpend: []
					}
				},
				form: null,
				params: {}
			} as never
		});
		await expect.element(page.getByText('Recent spend')).toBeVisible();
		expect(below('.financial-health-panel', '.recent-spend-panel')).toBe(16);
	});
});
