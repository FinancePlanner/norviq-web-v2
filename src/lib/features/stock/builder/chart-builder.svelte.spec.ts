import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import ChartBuilderTab from './ChartBuilderTab.svelte';

const app = vi.hoisted(() => ({ locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		}
	}
}));

afterEach(() => vi.restoreAllMocks());

const metric = { key: 'revenue', label: 'Revenue', format: 'currency', supportsTTM: true };

it.each(
	(['en', 'pt-PT'] as const).flatMap((locale) =>
		[1440, 1280, 1024, 768, 390].map((width) => [locale, width] as const)
	)
)('gives each choice the width of its words (%s, %i)', async (locale, width) => {
	app.locale = locale;
	const real = window.fetch;
	vi.spyOn(window, 'fetch').mockImplementation((input, init) =>
		typeof input === 'string' && input.startsWith('/portfolio/')
			? Promise.resolve(new Response(null, { status: 404 }))
			: real(input, init)
	);
	await page.viewport(width, 900);
	const { container } = await render(ChartBuilderTab, {
		symbol: 'ACME',
		vm: {
			error: '',
			groups: [{ key: 'income', label: 'Income', metrics: [{ ...metric, selected: true }] }]
		}
	});
	// The page has a sidebar beside it.
	container.style.width = `${width >= 1024 ? width - 312 : width - 32}px`;
	await document.fonts.ready;
	const labels = [...container.querySelectorAll('fieldset label > span')];
	expect(labels.map((e) => e.textContent)).toHaveLength(5);
	for (const label of labels) {
		const words = document.createRange();
		words.selectNodeContents(label);
		const text = words.getBoundingClientRect();
		const box = label.getBoundingClientRect();
		const word = `${label.textContent} at ${width}`;
		expect(text.left - box.left, word).toBeGreaterThanOrEqual(4);
		expect(box.right - text.right, word).toBeGreaterThanOrEqual(4);
		// On one line, like the others.
		expect(words.getClientRects(), word).toHaveLength(1);
		const choices = label.closest('fieldset')!.getBoundingClientRect();
		expect(box.right, word).toBeLessThanOrEqual(choices.right);
	}
	expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
});
