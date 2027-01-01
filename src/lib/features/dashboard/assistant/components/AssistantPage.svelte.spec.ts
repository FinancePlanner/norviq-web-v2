import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../../routes/layout.css';
import type { PageViewModel } from '../types.js';
import AssistantPage from './AssistantPage.svelte';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

const conversation = { id: 'c1', title: 'My budget', messages: [], seed: '' };
const vm = (over: Partial<PageViewModel> = {}): PageViewModel => ({
	conversations: [{ id: 'c1', title: 'My budget', updatedAt: 'Today', active: false }],
	active: null,
	tips: [],
	usage: { label: 'Free', remaining: '', isPro: false, freeNote: '' },
	errorMessage: '',
	imagesEnabled: false,
	documentsEnabled: false,
	...over
});

/** The headings a reader of the page meets, in order. */
const outline = () =>
	[...document.querySelectorAll<HTMLElement>('h1, h2, h3, h4')]
		.filter((heading) => heading.checkVisibility())
		.map((heading) => `${heading.localName} ${heading.textContent}`);
const regions = () =>
	page
		.getByRole('region')
		.elements()
		.map((region) => region.id);

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	vi.unstubAllGlobals();
	await page.viewport(innerWidth, innerHeight);
});

describe.each([390, 1440])('the outline of the page at %i px', (width) => {
	beforeEach(() => page.viewport(width, 900));

	it('has the visible title first, and no second main', async () => {
		render(AssistantPage, { vm: vm() });
		expect(outline()).toEqual([
			'h1 Ask Q. Answers come from your data.',
			'h2 Free',
			'h2 Proactive tips'
		]);
		expect(document.querySelector('main')).toBeNull();
		expect(regions()).toEqual(['assistant-workspace']);
		await expect
			.element(page.getByRole('region', { name: 'Ask Q. Answers come from your data.' }))
			.toBeVisible();
	});

	it('has the conversation under the name of the page', async () => {
		render(AssistantPage, { vm: vm({ active: conversation }) });
		expect(outline()).toEqual(['h1 Assistant', 'h2 My budget', 'h2 Free', 'h2 Proactive tips']);
		expect(document.querySelector('main')).toBeNull();
		await expect.element(page.getByRole('region', { name: 'My budget' })).toBeVisible();
	});
});

it('names its two side columns', async () => {
	await page.viewport(1440, 900);
	render(AssistantPage, { vm: vm() });
	await expect.element(page.getByRole('complementary', { name: 'Conversations' })).toBeVisible();
	await expect
		.element(page.getByRole('complementary', { name: 'Requests and tips' }))
		.toBeVisible();
});

it('keeps its name over the question about sharing data', async () => {
	await page.viewport(1440, 900);
	vi.stubGlobal('fetch', () =>
		Promise.resolve(
			Response.json(
				{ reason: 'AI_CONSENT_REQUIRED', consentUrl: '/ai-consent?next=/assistant' },
				{ status: 403 }
			)
		)
	);
	render(AssistantPage, { vm: vm() });
	await page.getByRole('button', { name: 'My budget' }).click();
	await expect
		.poll(outline)
		.toEqual([
			'h1 Assistant',
			'h2 Allow Norviq to share data with AI providers?',
			'h2 Free',
			'h2 Proactive tips'
		]);
});
