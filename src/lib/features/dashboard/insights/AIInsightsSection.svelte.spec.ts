import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import AIInsightsSection from './AIInsightsSection.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	await page.viewport(innerWidth, innerHeight);
});

const card = (title: string) => ({
	kindLabel: 'Portfolio',
	title,
	body: 'Your portfolio moved lower over the most recent trading day.',
	highlights: [{ label: 'Portfolio value', value: '17,852.93' }],
	disclaimer: 'Educational information, not financial advice.',
	error: ''
});
const ai = Promise.resolve({
	cards: [card('At a glance'), card('Where your money went'), card('Summary')],
	consentRequired: false,
	next: ''
});

beforeEach(() => {
	app.page.data.locale = 'en';
});

describe('the AI insights', () => {
	it('do not say that they load under the lock of a free account', async () => {
		render(AIInsightsSection, { isPro: false, ai: null });
		await expect.element(page.getByText('Pro feature')).toBeVisible();
		expect(document.body.textContent).not.toContain('Loading insights');
		const label = getComputedStyle(document.querySelector('.pro-gate-eyebrow')!);
		expect(label.opacity).toBe('1');
		expect(label.color).toBe(getComputedStyle(document.querySelector('.pro-gate-terms')!).color);
	});

	it('give their cards the whole width of the section', async () => {
		await page.viewport(1440, 900);
		render(AIInsightsSection, { isPro: true, ai });
		await expect.element(page.getByText('At a glance')).toBeVisible();
		const grid = document.querySelector('#ai-insights-grid')!.getBoundingClientRect();
		const first = document.querySelector('.ai-insight-card')!.getBoundingClientRect();
		expect(first.width).toBeGreaterThan(grid.width * 0.4);
	});

	it.each([
		[390, 16],
		[1440, 20]
	])('stand one card padding inside their section at %ipx', async (width, pad) => {
		await page.viewport(width, 900);
		render(AIInsightsSection, { isPro: true, ai });
		await expect.element(page.getByText('At a glance')).toBeVisible();
		const left = (selector: string) =>
			document.querySelector(selector)!.getBoundingClientRect().left;
		const section = left('.ai-insights-section') + 1; // its border
		expect(Math.round(left('#ai-insights-heading') - section)).toBe(pad);
		expect(Math.round(left('.ai-insight-card') - section)).toBe(pad);
	});

	it.each([390, 1440])('show the whole lock to a free account at %ipx', async (width) => {
		await page.viewport(width, 900);
		render(AIInsightsSection, { isPro: false, ai: null });
		const plans = page.getByRole('link', { name: 'See plans' });
		await expect.element(plans).toBeInTheDocument();
		const section = document.querySelector('.ai-insights-section')!.getBoundingClientRect();
		expect(plans.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(section.bottom);
	});

	it.each([
		['en', 320],
		['en', 390],
		['pt-PT', 320],
		['pt-PT', 390]
	])('hold the whole lock card in %s at %ipx', async (language, width) => {
		app.page.data.locale = language;
		await page.viewport(width, 900);
		render(AIInsightsSection, { isPro: false, ai: null });
		await expect.poll(() => document.querySelector('.pro-gate-card')).toBeTruthy();
		const section = document.querySelector('.ai-insights-section')!.getBoundingClientRect();
		const lock = document.querySelector('.pro-gate-card')!;
		const box = lock.getBoundingClientRect();
		expect(box.top).toBeGreaterThanOrEqual(section.top);
		expect(box.bottom).toBeLessThanOrEqual(section.bottom);
		expect(lock.scrollHeight).toBeLessThanOrEqual(lock.clientHeight);
	});

	it('give the consent question the same width as the cards', async () => {
		await page.viewport(1440, 900);
		render(AIInsightsSection, {
			isPro: true,
			ai: Promise.resolve({ cards: [], consentRequired: true, next: '/dashboard/insights' })
		});
		await expect.element(page.getByRole('button', { name: 'Allow' })).toBeVisible();
		const grid = document.querySelector('#ai-insights-grid')!.getBoundingClientRect();
		const consent = document.querySelector('#ai-consent-card')!.getBoundingClientRect();
		expect(Math.round(consent.width)).toBe(Math.round(grid.width));
		// A wide card must not make "Allow" a bar across the page.
		const box = (name: string) =>
			page.getByRole('button', { name }).element().getBoundingClientRect();
		expect(box('Allow').width).toBeLessThan(consent.width / 2);
		expect(box('Not now').top).toBe(box('Allow').top);
	});
});
