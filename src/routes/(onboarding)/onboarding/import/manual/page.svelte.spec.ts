import { beforeEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../../layout.css';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/state', () => app);
beforeEach(() => {
	app.page.data.locale = 'en';
});

const vm = (added = false) => ({
	category: 'stock',
	buyDate: '2027-01-15',
	rows: [{ symbol: 'TSLA', shares: '1', buyPrice: '10' }],
	error: '',
	added
});
const show = (open: boolean, form: object | null = null) =>
	render(Page, { data: { open, vm: vm() }, form } as never);
const rows = () =>
	page
		.getByRole('listitem')
		.elements()
		.map((row) => row.textContent.trim());
const RESULT = '/onboarding/done?from=holdings';
const refused = [
	{ symbols: 'TSLA, F', why: 'Your plan includes 5 holdings.' },
	{ symbols: 'GM', why: '' }
];

test('is the third of four parts in onboarding, and only there', async () => {
	const first = await show(true);
	await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
	await expect
		.element(page.getByRole('link', { name: 'Back' }))
		.toHaveAttribute('href', '/onboarding/import');
	await first.unmount();
	await show(false);
	await expect.element(page.getByRole('link', { name: 'Back' })).toBeVisible();
	expect(page.getByRole('progressbar').elements()).toHaveLength(0);
});

test('what was refused is said, and the way on is to the result', async () => {
	const { container } = await show(false, { vm: vm(true), refused, next: RESULT });
	const alert = page.getByRole('alert');
	await expect
		.element(alert)
		.toHaveTextContent('Some of your holdings were not saved. The others are in your portfolio.');
	expect(rows()).toEqual(['TSLA, F: Your plan includes 5 holdings.', 'GM']);
	const on = page.getByRole('link', { name: 'Continue', exact: true });
	await expect.element(on).toHaveAttribute('href', RESULT);
	// Onboarding is over, so there is no way back into it.
	expect(page.getByRole('link', { name: 'Back' }).elements()).toHaveLength(0);
	await expect.element(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
	expect(container.querySelector<HTMLInputElement>('form input[name=ended]')!.value).toBe('1');
	// One main action.
	expect(container.querySelectorAll('[data-nq-btn=primary]')).toHaveLength(1);
});

test('for someone finished long ago it is said too, with the way back as it was', async () => {
	const { container } = await show(false, { vm: vm(true), refused });
	await expect.element(page.getByRole('alert')).toHaveTextContent('TSLA, F');
	expect(page.getByRole('link', { name: 'Continue', exact: true }).elements()).toHaveLength(0);
	await expect.element(page.getByRole('link', { name: 'Back' })).toBeVisible();
	expect(container.querySelector('input[name=ended]')).toBeNull();
});

test('nothing saved is said as that', async () => {
	await show(true, { vm: vm(), refused });
	const alert = page.getByRole('alert');
	await expect.element(alert).toHaveTextContent('None of these holdings were saved.');
	await expect.element(page.getByRole('link', { name: 'Back' })).toBeVisible();
});

test('in Portuguese', async () => {
	app.page.data.locale = 'pt-PT';
	await show(false, {
		vm: vm(true),
		refused: [refused[0], { symbols: '?', why: 'Invalid stock symbol.' }]
	});
	await expect
		.element(page.getByRole('alert'))
		.toHaveTextContent(
			'Algumas das suas posições não foram guardadas. As outras estão no seu portefólio.'
		);
	expect(rows()).toEqual(['TSLA, F: O seu plano inclui 5 posições.', '?: Símbolo inválido.']);
});
