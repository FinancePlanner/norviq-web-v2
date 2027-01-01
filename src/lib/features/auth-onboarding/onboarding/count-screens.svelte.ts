import { capture } from '#lib/analytics/index.js';
import type { SeenScreen } from './flow.js';

const count = (step: SeenScreen | null) => {
	if (step) capture('onboarding_step_viewed', { step });
};

/**
 * Called by a page: counts each screen it shows, once until it shows another. Null is not counted.
 */
export function countScreens(screen: () => SeenScreen | null): void {
	// Derived, so that only another name counts: a new answer or load with the same one does not.
	const shown = $derived(screen());
	$effect(() => count(shown));
	$effect(() => {
		// Back from the browser's cache mounts nothing.
		const back = (event: PageTransitionEvent) => {
			if (event.persisted) count(shown);
		};
		window.addEventListener('pageshow', back);
		return () => window.removeEventListener('pageshow', back);
	});
}
