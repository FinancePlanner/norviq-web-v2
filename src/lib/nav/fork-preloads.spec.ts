import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The expense and crypto dialogs show a form route they got with preloadData().
// With experimental.forkPreloads, SvelteKit also renders that route in a Svelte
// fork which is never committed or discarded. With Svelte 5.57.3 the form in the
// dialog then stops updating: a failed save shows no error, and Escape does not
// close the salary dialog. Only a production build shows it, and a component test
// cannot (it mounts the form without SvelteKit), so the flag itself is checked.
// Before turning it on again, save a form that fails in each of those dialogs.
describe('vite.config.ts', () => {
	it('leaves experimental.forkPreloads off', () => {
		expect(readFileSync('vite.config.ts', 'utf8')).not.toMatch(/forkPreloads\s*:\s*true/);
	});
});
