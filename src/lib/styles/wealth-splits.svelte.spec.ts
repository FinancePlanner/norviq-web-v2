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

describe('the Period page', () => {
	it('keeps its three blocks one section gap apart', async () => {
		await page.viewport(1440, 900);
		const host = document.createElement('div');
		host.className = 'command-center-page';
		host.innerHTML = `<section class="cc-rail">
			<div class="cc-pulse-grid"><div>a</div></div>
			<section class="why-moved-strip glass-card">b</section>
			<div class="overview-dashboard-grid"><div>c</div></div>
		</section>`;
		document.body.appendChild(host);
		expect(below('.cc-pulse-grid', '.why-moved-strip')).toBe(24);
		expect(below('.why-moved-strip', '.overview-dashboard-grid')).toBe(24);
		host.remove();
	});
});
