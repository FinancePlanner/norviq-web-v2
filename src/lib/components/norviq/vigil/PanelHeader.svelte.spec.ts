import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import PanelHeader from './PanelHeader.svelte';

const trailing = createRawSnippet(() => ({
	render: () => `<div>
		<a id="link" href="/x">View all</a>
		<a id="ghost-link" data-nq-btn="ghost" href="/x">Close</a>
		<button id="ghost" data-nq-btn="ghost">Previous</button>
		<span id="text">Planning only</span>
	</div>`
}));

const style = (id: string) => getComputedStyle(document.getElementById(id)!);
/** A token as the browser computes it, to compare with a computed colour. */
function token(name: string): string {
	const probe = document.body.appendChild(document.createElement('i'));
	probe.style.color = `var(${name})`;
	const colour = getComputedStyle(probe).color;
	probe.remove();
	return colour;
}

describe('the end of a panel header', () => {
	it.each(['light', 'dark'])('keeps gold for links, %s', (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		render(PanelHeader, { title: 'Drift', trailing });
		expect(style('link').color).toBe(token('--color-tint'));
		expect(style('link').fontWeight).toBe('600');
		expect(style('text').color).toBe(token('--muted-foreground'));
		expect(style('text').fontWeight).toBe('400');
		for (const id of ['ghost-link', 'ghost']) expect(style(id).color).toBe(token('--foreground'));
		document.documentElement.classList.remove('dark');
	});
});
