import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../layout.css';
import Page from './+page.svelte';

/** What the page does once its form was answered. */
const answers = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock('$app/forms', () => ({
	enhance: (form: HTMLFormElement, submit: (input: object) => Promise<(o: object) => unknown>) =>
		form.addEventListener('submit', (event) => {
			event.preventDefault();
			const sender = event.submitter as HTMLButtonElement;
			const after = submit({ formElement: form, action: new URL(sender.formAction) });
			answers.push(async () => {
				await (
					await after
				)({ update: () => Promise.resolve() });
			});
		})
}));
beforeEach(() => {
	answers.length = 0;
});

const LIST = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const row = (line: number, symbol: string, replacesExisting: boolean, foreignHolding = false) => ({
	line,
	symbol,
	shares: '1',
	buyPrice: '',
	buyDate: '',
	replacesExisting,
	foreignHolding
});

describe('csv import page', () => {
	it('notes which preview rows replace an existing holding', async () => {
		const data = { open: true, providers: ['generic'], provider: 'generic', portfolioListId: LIST };
		const form = {
			preview: {
				provider: 'generic',
				rows: [row(2, 'AAPL', true), row(3, 'MSFT', false)],
				needsMergeConfirm: false,
				portfolioListId: '',
				errors: [],
				error: '',
				committed: false,
				inserted: 0,
				updated: 0
			}
		};
		render(Page, { data, form } as never);
		await expect.element(page.getByText('Replaces your existing AAPL')).toBeVisible();
		expect(page.getByText('Replaces your existing MSFT').elements()).toHaveLength(0);
	});

	it('carries the portfolio id through the form posts', () => {
		const data = { open: true, providers: ['generic'], provider: 'generic', portfolioListId: LIST };
		render(Page, { data, form: null } as never);
		const input = document.querySelector('#csv-form input[name="portfolio_list_id"]');
		expect((input as HTMLInputElement).value).toBe(LIST);
	});

	it('offers the replace toggle only for a holding the import does not own', async () => {
		const data = { open: true, providers: ['generic'], provider: 'generic', portfolioListId: '' };
		const preview = (rows: ReturnType<typeof row>[], needsMergeConfirm = false) => ({
			preview: {
				provider: 'generic',
				portfolioListId: '',
				rows,
				errors: [],
				error: '',
				committed: false,
				inserted: 0,
				updated: 0,
				needsMergeConfirm
			}
		});
		const own = render(Page, { data, form: preview([row(2, 'AAPL', true)]) } as never);
		expect(document.querySelector('input[name="confirm_merge_existing"]')).toBeNull();
		await own.unmount();
		render(Page, { data, form: preview([row(3, 'MSFT', true, true)], true) } as never);
		const box = document.querySelector('input[name="confirm_merge_existing"]') as HTMLInputElement;
		expect(box.getAttribute('form')).toBe('csv-form');
		expect(box.checked).toBe(true);
		await expect.element(page.getByText(/Replace positions you already hold in/)).toBeVisible();
	});

	it('keeps the toggle after a mixed 409 re-preview, when no row is flagged foreign', async () => {
		const data = { open: true, providers: ['generic'], provider: 'generic', portfolioListId: '' };
		render(Page, {
			data,
			form: {
				preview: {
					provider: 'generic',
					portfolioListId: '',
					rows: [row(2, 'MSFT', true)],
					errors: [],
					error: 'Some holdings were not created by this import.',
					committed: false,
					inserted: 0,
					updated: 0,
					needsMergeConfirm: true
				}
			}
		} as never);
		const box = document.querySelector('input[name="confirm_merge_existing"]') as HTMLInputElement;
		expect(box.checked).toBe(true);
		await expect.element(page.getByText(/hold in\s+MSFT\. Without this/)).toBeVisible();
	});

	const csv = (open: boolean, form: object | null = null) =>
		render(Page, {
			data: { open, providers: ['generic'], provider: 'generic', portfolioListId: '' },
			form
		} as never);
	const partly = {
		provider: 'generic',
		portfolioListId: '',
		rows: [],
		errors: ['Line 3: bad'],
		error: '',
		committed: true,
		inserted: 1,
		updated: 0,
		needsMergeConfirm: false
	};

	it('is the third of four parts in onboarding, and only there', async () => {
		const first = await csv(true);
		await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
		await expect
			.element(page.getByRole('link', { name: 'Back' }))
			.toHaveAttribute('href', '/onboarding/import');
		await first.unmount();
		await csv(false);
		await expect
			.element(page.getByRole('link', { name: 'Back' }))
			.toHaveAttribute('href', '/settings/integrations');
		expect(page.getByRole('progressbar').elements()).toHaveLength(0);
	});

	describe('the focus', () => {
		const preview = { ...partly, committed: false, errors: [], rows: [row(2, 'AAPL', false)] };
		const next = '/onboarding/done?from=holdings';
		const panel = () => document.querySelector('.csv-preview');
		const sendFile = async () => {
			const file = new File(['symbol'], 'a.csv', { type: 'text/csv' });
			await page.getByLabelText('CSV file').upload(file);
		};

		it.each([
			['some rows were skipped', { preview: partly, next }],
			['some rows were skipped, long after onboarding', { preview: partly }],
			['it failed', { preview: { ...preview, rows: [], error: 'Import failed.' } }]
		])('is on the answer to an import, when %s', async (_name, form) => {
			const screen = await csv(true, { preview });
			expect(document.activeElement).toBe(document.body);
			await sendFile();
			await page.getByRole('button', { name: 'Import 1 positions' }).click();
			await screen.rerender({ form } as never);
			await answers[0]();
			expect(document.activeElement).toBe(panel());
		});

		it('stays on a button that is still there', async () => {
			const screen = await csv(true);
			await sendFile();
			const button = page.getByRole('button', { name: 'Preview import' });
			await button.click();
			await screen.rerender({ form: { preview } } as never);
			await answers[0]();
			await expect.element(button).toHaveFocus();

			const again = page.getByRole('button', { name: 'Import 1 positions' });
			await again.click();
			await screen.rerender({
				form: { preview: { ...preview, error: 'Import failed.', needsMergeConfirm: true } }
			} as never);
			await answers[1]();
			await expect.element(again).toHaveFocus();
		});

		it('is left alone when a page opens with an answer', async () => {
			await csv(false, { preview: partly, next });
			await expect.element(page.getByText('Line 3: bad')).toBeVisible();
			expect(document.activeElement).toBe(document.body);
		});
	});

	it('leads on when some rows were saved, though onboarding is over by then', async () => {
		const next = '/onboarding/done?from=holdings';
		const first = await csv(false, { preview: partly, next });
		await expect
			.element(page.getByRole('link', { name: 'Continue' }))
			.toHaveAttribute('href', next);
		await expect.element(page.getByText('Line 3: bad')).toBeVisible();
		await expect.element(page.getByRole('progressbar')).toBeVisible();
		// Back would lead out of it, and forget the page set aside.
		expect(page.getByRole('link', { name: 'Back' }).elements()).toHaveLength(0);
		const ended = () => document.querySelector<HTMLInputElement>('#csv-form input[name=ended]');
		expect(ended()!.value).toBe('1');
		await first.unmount();
		await csv(false, { preview: partly });
		expect(page.getByRole('link', { name: 'Continue' }).elements()).toHaveLength(0);
		await expect.element(page.getByRole('link', { name: 'Back' })).toBeVisible();
		expect(ended()).toBeNull();
	});

	it('still leads on while another file is looked at', async () => {
		const next = '/onboarding/done?from=holdings';
		await csv(false, { preview: { ...partly, committed: false }, next });
		await expect
			.element(page.getByRole('link', { name: 'Continue' }))
			.toHaveAttribute('href', next);
	});
});
