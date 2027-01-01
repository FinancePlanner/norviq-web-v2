import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import type { ValuationResult } from '../detail.js';
import { openValuation, panels } from '../panels.svelte.js';
import DialogFixture from './__fixtures__/ValuationDialog.svelte';

const nav = vi.hoisted(() => ({ invalidateAll: vi.fn<() => Promise<void>>() }));
vi.mock('$app/navigation', () => ({ invalidateAll: nav.invalidateAll }));
vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));

/** A promise settled by hand. */
function held<T>() {
	let settle!: (value: T) => void;
	const promise = new Promise<T>((resolve) => {
		settle = resolve;
	});
	return { promise, settle };
}

beforeEach(() => {
	nav.invalidateAll.mockReset().mockResolvedValue();
});
afterEach(() => {
	panels.valuation = null;
	vi.unstubAllGlobals();
});

describe('the valuation dialog', () => {
	const vm = {
		symbol: 'nvda',
		exists: true,
		bearLow: '80',
		bearHigh: '100',
		baseLow: '120',
		baseHigh: '140',
		bullLow: '160',
		bullHigh: '200.5',
		rationale: '',
		targetDate: ''
	};
	const SAVE = 'Could not save valuation. Check your ranges and try again.';
	const sent: string[] = [];
	let answer: (method: string) => Promise<Response>;

	beforeEach(() => {
		sent.length = 0;
		vi.stubGlobal('fetch', (_url: string, init: RequestInit = {}) => {
			const method = init.method ?? 'GET';
			sent.push(method);
			return answer(method);
		});
	});
	const json = (result: ValuationResult, status = 200) =>
		Promise.resolve(Response.json(result, { status }));
	/** The form of the dialog, open. */
	async function open() {
		answer = () => json({ panel: 'form', vm });
		await render(DialogFixture);
		await openValuation('NVDA');
		await expect.element(page.getByRole('button', { name: 'Save valuation' })).toBeVisible();
		sent.length = 0;
	}
	const save = () => userEvent.click(page.getByRole('button', { name: 'Save valuation' }));
	const low = () => document.querySelector<HTMLInputElement>('input[name="bear_low"]')!;
	const dialogIsOpen = () => document.querySelector('dialog')!.open;

	it.each([
		['the API refuses', () => json({ panel: 'error', message: SAVE })],
		['the page is down', () => Promise.resolve(new Response('', { status: 502 }))],
		['nothing answers', () => Promise.reject(new TypeError('Failed to fetch'))]
	])('says that the save failed and keeps what was typed when %s', async (_name, refusal) => {
		await open();
		await userEvent.fill(page.elementLocator(low()), '81.25');
		answer = refusal;
		await save();
		await expect.element(page.getByText(SAVE)).toBeVisible();
		expect(low().value).toBe('81.25');
		expect(nav.invalidateAll).not.toHaveBeenCalled();

		answer = () => json({ redirect: '/portfolio/nvda' });
		await save();
		await expect.poll(dialogIsOpen).toBe(false);
		expect(nav.invalidateAll).toHaveBeenCalledOnce();
	});

	it('sends the form once while the answer is not here', async () => {
		await open();
		const late = held<Response>();
		answer = () => late.promise;
		const form = document.querySelector('form')!;
		form.requestSubmit();
		form.requestSubmit();
		expect(sent).toEqual(['POST']);
		late.settle(Response.json({ panel: 'error', message: SAVE }));
		await expect.element(page.getByText(SAVE)).toBeVisible();
	});

	it('opens again to tell a failure that comes after it was closed', async () => {
		await open();
		await userEvent.fill(page.elementLocator(low()), '81.25');
		const late = held<Response>();
		answer = () => late.promise;
		await save();
		await userEvent.click(page.getByRole('button', { name: 'Cancel' }));
		await expect.poll(dialogIsOpen).toBe(false);
		late.settle(Response.json({ panel: 'error', message: SAVE }));
		await expect.element(page.getByText(SAVE)).toBeVisible();
		expect(low().value).toBe('81.25');
	});

	it('says so when the form cannot be loaded, and shows none of before', async () => {
		await open();
		answer = () => Promise.resolve(new Response('', { status: 502 }));
		await openValuation('NVDA');
		await expect.element(page.getByText("Couldn't load the form. Try again.")).toBeVisible();
		expect(document.querySelector('form')).toBeNull();
	});
});
