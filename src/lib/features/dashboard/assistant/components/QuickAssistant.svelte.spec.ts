import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';

const state = vi.hoisted(() => {
	const data: { features: Record<string, boolean>; locale?: string } = { features: {} };
	return { page: { url: new URL('https://norviq.test/dashboard'), data } };
});
vi.mock('$app/state', () => state);

// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { requestQuickQ } from '../quick-open.svelte.js';
import { QUOTA_EXHAUSTED, UPGRADE_REQUIRED } from '../stream.js';
import QuickAssistant from './QuickAssistant.svelte';

const note = (left: number) => `${left} of 5 free requests left this month`;
let left = 1;
const asked: string[] = [];

beforeEach(() => {
	left = 1;
	asked.length = 0;
	state.page.data = { features: {} };
	localStorage.clear();
	const answer = (url: string, init?: RequestInit): Response => {
		asked.push(`${init?.method ?? 'GET'} ${url}`);
		if (url === '/assistant/usage')
			return Response.json({ label: '', remaining: '', isPro: false, freeNote: note(left) });
		if (url === '/assistant/quick' && init?.method === 'POST') return Response.json({ id: 'c1' });
		if (url === '/assistant/quick')
			return Response.json({ imagesEnabled: true, documentsEnabled: true });
		left = 0;
		return new Response('event: error\ndata: {"message":"x","code":"quota_exhausted"}\n\n', {
			headers: { 'content-type': 'text/event-stream' }
		});
	};
	vi.stubGlobal('fetch', (url: string, init?: RequestInit) => Promise.resolve(answer(url, init)));
});
afterEach(() => vi.unstubAllGlobals());

// The star is hidden from 1024px up, where the top bar opens the card.
async function openCard() {
	await page.viewport(390, 844);
	render(QuickAssistant);
	await page.getByRole('button', { name: 'Ask Q' }).click();
}

test('a free account sees the count, and a used-up month links to the plans', async () => {
	await openCard();
	await expect.element(page.getByText(note(1))).toBeVisible();
	await page.getByRole('textbox', { name: 'Ask Q' }).fill('Am I on budget?');
	await page.getByRole('button', { name: 'Send' }).click();
	await expect.element(page.getByRole('alert')).toHaveTextContent(QUOTA_EXHAUSTED);
	await expect
		.element(page.getByRole('link', { name: 'See plans' }))
		.toHaveAttribute('href', '/settings/subscription');
	await expect.element(page.getByText(note(0))).toBeVisible();
	await expect.element(page.getByRole('textbox', { name: 'Ask Q' })).toHaveValue('Am I on budget?');
});

test('attaching on a free account offers the plans', async () => {
	await openCard();
	await expect.element(page.getByText(note(1))).toBeVisible();
	const click = new MouseEvent('click', { bubbles: true, cancelable: true });
	page.getByLabelText('Attach files').element().dispatchEvent(click);
	expect(click.defaultPrevented).toBe(true);
	await expect.element(page.getByRole('alert')).toHaveTextContent(UPGRADE_REQUIRED);
});

test('Pro shows no count and does not ask for one', async () => {
	state.page.data = { features: { ai_insights: true } };
	await openCard();
	await expect.element(page.getByLabelText('Attach files')).toBeInTheDocument();
	expect(asked).not.toContain('GET /assistant/usage');
	await expect.element(page.getByText(/free requests left/)).not.toBeInTheDocument();
});

test.each(['en', 'pt-PT'])('a file dropped on the card is attached (%s)', async (locale) => {
	state.page.data = { features: { ai_insights: true }, locale };
	await page.viewport(390, 844);
	render(QuickAssistant);
	await page.getByRole('button').first().click();
	await expect.element(page.getByRole('dialog')).toBeVisible();
	await expect.poll(() => document.querySelector('input[type=file]')).not.toBeNull();
	const dataTransfer = new DataTransfer();
	dataTransfer.items.add(new File(['a,b'], 'trades.csv', { type: 'text/csv' }));
	const box = page.getByRole('dialog').getByRole('textbox').element();
	box.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
	await expect.element(page.getByText('trades.csv')).toBeVisible();
});

test('the card loads on the first opening, closes, and opens again', async () => {
	await page.viewport(390, 844);
	render(QuickAssistant);
	expect(document.querySelector('dialog')).toBeNull();
	await page.getByRole('button', { name: 'Ask Q' }).click();
	await expect.element(page.getByRole('dialog')).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
	await page.getByRole('button', { name: 'Ask Q' }).click();
	await expect.element(page.getByRole('dialog')).toBeVisible();
});

test("the top bar's request opens the card, but one from before the mount does not", async () => {
	requestQuickQ();
	render(QuickAssistant);
	expect(document.querySelector('dialog')).toBeNull();
	requestQuickQ();
	await expect.element(page.getByRole('dialog')).toBeVisible();
});
