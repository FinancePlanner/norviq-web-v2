import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The expense dialogs show a form route they got with preloadData(). With
// experimental.forkPreloads, SvelteKit also renders that route in a Svelte fork
// which is never committed. With Svelte 5.57.3, in a production build, the salary,
// plan item, category and recurring dialogs then got stuck: a failed save showed
// no error, and Cancel did not close them. The record spend and crypto dialogs
// kept working, so testing those proves nothing. A component test cannot show the
// fault (it mounts the form without SvelteKit), so the flag itself is checked.
// Before turning it on again, save a form that fails, and press Cancel, in each
// of those four.
describe('vite.config.ts', () => {
	it('does not use experimental.forkPreloads', () => {
		// Any use of the option, whatever the value. Lines that are only a comment do not count.
		const code = readFileSync('vite.config.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '');
		expect(code).not.toContain('forkPreloads');
	});
});
