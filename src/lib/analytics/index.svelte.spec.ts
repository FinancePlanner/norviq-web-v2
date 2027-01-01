import { expect, test, vi } from 'vitest';
import { capture, initAnalytics } from './index.js';

const posthog = vi.hoisted(() => [] as unknown[]);
vi.mock('./posthog.js', () => ({
	initPostHog: () => posthog.push('init'),
	norviqAnalytics: { capture: (...call: unknown[]) => posthog.push(call) }
}));

// A page mounts before the layout that starts analytics.
test('what a page sends before analytics has started arrives after it has', async () => {
	capture('early', { step: 'welcome' });
	initAnalytics({ posthog: { token: 'test', host: 'http://posthog.test' } });
	capture('later');
	await vi.waitFor(() =>
		expect(posthog).toEqual(['init', ['early', { step: 'welcome' }], ['later', undefined]])
	);
});
