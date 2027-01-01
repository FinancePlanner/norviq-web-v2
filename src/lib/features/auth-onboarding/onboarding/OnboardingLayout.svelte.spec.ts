import { createRawSnippet } from 'svelte';
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import OnboardingLayout from './OnboardingLayout.svelte';

vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/'), state: {} }
}));

test('no link loads its page before it is pressed: opening one can end or forget something', async () => {
	document.body.dataset.sveltekitPreloadData = 'hover';
	const children = createRawSnippet(() => ({
		render: () => '<a href="/onboarding/import">Back</a>'
	}));
	const { container } = await render(OnboardingLayout, { children });
	const links = [...container.querySelectorAll('a')];
	expect(links.length).toBeGreaterThan(1);
	for (const link of links) {
		const closest = link.closest<HTMLElement>('[data-sveltekit-preload-data]')!;
		expect(closest.dataset.sveltekitPreloadData).toBe('false');
	}
	delete document.body.dataset.sveltekitPreloadData;
});
