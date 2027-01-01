// Client analytics entry. The root layout calls initAnalytics(data.runtime)
// once on mount, trackPageview() after each client navigation (Go captured a
// pageview on htmx:after:settle) and captureOnce() when a later navigation
// delivers a new capture-once event.
//
// PostHog and Sentry are imported lazily, so a page without either configured
// downloads neither.
import type { PostHogCaptureOnce, RuntimeConfig } from './types.js';

export type { RuntimeConfig, PostHogCaptureOnce } from './types.js';

let posthogModule: Promise<typeof import('./posthog.js')> | null = null;
// A page mounts before the root layout that calls initAnalytics, so its events wait for that.
let started: () => void;
const start = new Promise<void>((resolve) => {
	started = resolve;
});

export function initAnalytics(runtime: RuntimeConfig | null | undefined): void {
	if (runtime?.sentry?.dsn) {
		sentryWanted = true;
		import('./sentry.js').then((m) => m.initSentry(runtime.sentry), console.error);
	}
	const posthog = runtime?.posthog;
	if (posthog?.token && posthog.host) {
		posthogModule = import('./posthog.js');
		posthogModule.then((m) => m.initPostHog(posthog), console.error);
		started();
		return;
	}
	// Go always defined window.norviqAnalytics; without PostHog its calls are
	// no-ops, and queued landing clicks are dropped the same way.
	window.norviqAnalytics = { capture() {}, identify() {}, reset() {} };
	window.__norviqAnalyticsQueue = { push() {} };
	started();
}

export function trackPageview(): void {
	void posthogModule?.then((m) => m.capturePageview());
}

export function captureOnce(once: PostHogCaptureOnce | null | undefined): void {
	if (!once?.event) return;
	void posthogModule?.then((m) => m.applyCaptureOnce(once));
}

/** norviqAnalytics.capture for components: a no-op without PostHog. */
export function capture(event: string, properties?: Record<string, unknown>): void {
	void start.then(() => posthogModule?.then((m) => m.norviqAnalytics.capture(event, properties)));
}

let sentryWanted = false;

/** Forwards an unexpected client error to Sentry when a DSN is configured (hooks.client.ts). */
export function reportClientError(thrown: unknown): void {
	if (!sentryWanted) return;
	import('./sentry.js').then((m) => m.captureClientError(thrown), console.error);
}
