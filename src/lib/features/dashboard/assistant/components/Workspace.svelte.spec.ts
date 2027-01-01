import { afterEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';

const state = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => state);

// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { MuseChat } from '../muse.svelte.js';
import { QUOTA_EXHAUSTED, UPGRADE_REQUIRED } from '../stream.js';
import Workspace from './Workspace.svelte';

const LEFT = '1 of 5 free requests left this month';
const show = (freeNote: string, onSettled = vi.fn<() => void>()) => {
	render(Workspace, {
		vm: { id: 'c1', title: 'Q', messages: [], seed: '' },
		muse: new MuseChat(),
		imagesEnabled: true,
		documentsEnabled: true,
		freeNote,
		onSettled,
		reload: async () => {}
	});
	return onSettled;
};
const attach = () => page.getByLabelText('Attach files').element() as HTMLInputElement;
const plans = page.getByRole('link', { name: 'See plans' });
function pick(input: HTMLInputElement) {
	const files = new DataTransfer();
	files.items.add(new File(['a,b'], 'trades.csv', { type: 'text/csv' }));
	input.files = files.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}

afterEach(() => {
	vi.unstubAllGlobals();
	state.page.data.locale = 'en';
});

test('a free account sees what is left', async () => {
	show(LEFT);
	await expect.element(page.getByText(LEFT)).toBeVisible();
});

test('a free account that attaches is offered the plans, and nothing is attached', async () => {
	show(LEFT);
	const click = new MouseEvent('click', { bubbles: true, cancelable: true });
	attach().dispatchEvent(click);
	expect(click.defaultPrevented).toBe(true);
	await expect.element(page.getByRole('alert')).toHaveTextContent(UPGRADE_REQUIRED);
	await expect.element(plans).toHaveAttribute('href', '/settings/subscription');
	pick(attach());
	await expect.element(page.getByText('trades.csv')).not.toBeInTheDocument();
});

test('Pro attaches as before', async () => {
	show('');
	pick(attach());
	await expect.element(page.getByText('trades.csv')).toBeVisible();
	await expect.element(plans).not.toBeInTheDocument();
});

test('a used-up month keeps the question, links to the plans and refreshes the count', async () => {
	const refusal =
		'event: started\ndata: {}\n\nevent: error\ndata: {"message":"x","code":"quota_exhausted"}\n\n';
	vi.stubGlobal('fetch', () =>
		Promise.resolve(new Response(refusal, { headers: { 'content-type': 'text/event-stream' } }))
	);
	const settled = show('0 of 5 free requests left this month');
	const box = page.getByRole('textbox', { name: 'Message Q' });
	await box.fill('How am I doing?');
	await page.getByRole('button', { name: 'Send' }).click();
	await expect.element(page.getByRole('alert')).toHaveTextContent(QUOTA_EXHAUSTED);
	await expect.element(plans).toBeVisible();
	await expect.element(box).toHaveValue('How am I doing?');
	expect(settled).toHaveBeenCalledTimes(1);
});

test.each(['en', 'pt-PT'])('a file dropped on the message is attached (%s)', async (locale) => {
	state.page.data.locale = locale;
	show('');
	const dataTransfer = new DataTransfer();
	dataTransfer.items.add(new File(['a,b'], 'trades.csv', { type: 'text/csv' }));
	const over = new DragEvent('dragover', { dataTransfer, bubbles: true, cancelable: true });
	const box = page.getByRole('textbox').element();
	box.dispatchEvent(over);
	expect(over.defaultPrevented).toBe(true);
	box.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
	await expect.element(page.getByText('trades.csv')).toBeVisible();
});
