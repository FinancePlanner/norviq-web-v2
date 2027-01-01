import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import AchievementCard from './AchievementCard.svelte';
import type { CardViewModel } from './viewmodel.js';

const app = vi.hoisted(() => ({ locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		}
	}
}));

const card = {
	title: 'First steps',
	description: '',
	icon: 'target',
	tiers: [],
	showProgress: true,
	current: 1,
	target: 7,
	formItems: []
} as unknown as CardViewModel;

it.each([
	['en', '1 of 7'],
	['pt-PT', '1 de 7']
] as const)('the progress has the title and a spoken value (%s)', async (locale, value) => {
	app.locale = locale;
	render(AchievementCard, { card });
	const title = document.querySelector('h3')!.textContent;
	const bar = page.getByRole('progressbar', { name: title, exact: true });
	await expect.element(bar).toHaveAttribute('aria-valuetext', value);
	await expect.element(bar).toHaveAttribute('aria-valuenow', '1');
});
