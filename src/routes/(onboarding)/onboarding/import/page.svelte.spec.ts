import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import portuguese from '#lib/i18n/pt-PT.json';
import Page from './+page.svelte';
import type { PageProps } from './$types';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/state', () => app);
vi.mock('$app/navigation', () => ({ afterNavigate: () => undefined }));
vi.mock('$app/forms', () => ({ enhance: () => undefined }));

const sent: [string, unknown][][] = [];
function record(event: SubmitEvent) {
	event.preventDefault();
	sent.push([...new FormData(event.target as HTMLFormElement, event.submitter)]);
}
const show = (form: PageProps['form'] = null) =>
	render(Page, { data: {} as PageProps['data'], form, params: {} });
const ways = (name = 'How do you want to add what you own?') =>
	page.getByRole('radiogroup', { name });

beforeEach(async () => {
	sent.length = 0;
	app.page.data.locale = 'en';
	await page.viewport(320, 700);
	document.addEventListener('submit', record);
});
afterEach(() => document.removeEventListener('submit', record));

test('a way is chosen with the keyboard and sent, and there is no way back', async () => {
	const { container } = await show();
	await expect.element(ways()).toBeVisible();
	await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
	await userEvent.keyboard('{Tab}');
	await expect.element(page.getByRole('radio', { name: 'From a file' })).toHaveFocus();
	await userEvent.keyboard('{ArrowDown}{ArrowDown}');
	await expect.element(page.getByRole('radio', { name: 'Later' })).toBeChecked();
	await userEvent.keyboard('{Tab}{Enter}');
	expect(sent).toEqual([[['way', 'later']]]);

	expect(container.querySelector('a')).toBeNull();
	for (const target of container.querySelectorAll('button, label'))
		expect(target.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
	expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
});

test('nothing chosen is said at the question', async () => {
	await show({ problem: 'Choose one to go on.' });
	await expect.element(page.getByRole('alert')).toHaveTextContent('Choose one to go on.');
	await expect.element(ways()).toHaveAccessibleDescription('Choose one to go on.');
});

test('everything is in Portuguese', async () => {
	app.page.data.locale = 'pt-PT';
	const known = new Set(Object.values(portuguese));
	const { container } = await show({ problem: 'Choose one to go on.' });
	const found = [document.title.replace(/ - Norviq$/, '')];
	const nodes = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
	while (nodes.nextNode()) found.push(nodes.currentNode.nodeValue!.trim());
	expect(found.filter(Boolean).length).toBeGreaterThan(8);
	expect(found.filter((text) => text && !known.has(text))).toEqual([]);
});
