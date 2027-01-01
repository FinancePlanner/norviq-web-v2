import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const article = (id: string) => ({
	id,
	headline: 'Headline ' + id,
	summary: 'A short summary.',
	url: '',
	relationship: 'Holding',
	eventType: '',
	severity: '',
	symbol: 'VT',
	source: 'Yahoo',
	timeAgo: '1h ago',
	whyItMatters: '',
	exposure: '',
	thesisImpact: '',
	thesisURL: '',
	isSaved: false
});

describe('Thesis Watch', () => {
	it.each([
		[390, 16],
		[1440, 20]
	])('keeps article cards as far apart as their padding at %ipx', async (width, gap) => {
		await page.viewport(width, 900);
		const vm = { filter: 'for_you', loadError: false, articles: [article('a'), article('b')] };
		render(Page, { props: { data: { vm, isPro: true }, form: null, params: {} } } as never);
		await expect.element(page.getByText('Headline b')).toBeVisible();
		const [first, second] = [...document.querySelectorAll('.news-card')].map((card) =>
			card.getBoundingClientRect()
		);
		expect(Math.round(second.top - first.bottom)).toBe(gap);
	});
});
