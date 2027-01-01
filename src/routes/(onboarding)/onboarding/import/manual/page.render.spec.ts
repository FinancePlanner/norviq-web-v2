import { expect, test, vi } from 'vitest';
import { render } from 'svelte/server';
import Page from './+page.svelte';

vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));
vi.mock('$app/navigation', () => ({ afterNavigate: () => undefined }));
vi.mock('$app/forms', () => ({ enhance: () => undefined }));

test('without JavaScript nothing is said about how many rows are ready', () => {
	const vm = {
		category: 'stock',
		buyDate: '2027-01-15',
		rows: [{ symbol: 'F', shares: '1', buyPrice: '10' }],
		error: '',
		added: false
	};
	const { body } = render(Page, { props: { data: { open: true, vm }, form: null } as never });
	expect(body).toContain('Import and continue');
	expect(body).not.toContain('ready');
});
