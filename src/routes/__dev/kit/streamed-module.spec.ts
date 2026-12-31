import { setTimeout as wait } from 'node:timers/promises';
import { expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => void>() }));

import StreamedModule from './StreamedModule.svelte';

// Effects do not run on the server. A rejection that nobody handles there ends the process.
it('handles a promise that fails while the page is rendered on the server', async () => {
	const unhandled = vi.fn<(reason: unknown) => void>();
	process.on('unhandledRejection', unhandled);
	try {
		const { promise, reject } = Promise.withResolvers<never>();
		const { body } = render(StreamedModule, {
			props: { rows: promise, onRetry: () => Promise.resolve() }
		});
		reject(new Error('sample failure'));
		await wait(20);
		expect(body).toContain('aria-busy="true"');
		expect(unhandled).not.toHaveBeenCalled();
	} finally {
		process.off('unhandledRejection', unhandled);
	}
});
