// Where Quick Q shows. Apart from quick.ts, because every signed-in page loads
// this and only the opened card needs the rest.

/**
 * Whether (app)/+layout.svelte mounts the Quick Q card: on every plan, unless a
 * guided step covers the page. AppShell's "Ask Q" opens the card only then;
 * a layout that never mounts it (/oauth/consent) links to full Q instead.
 */
export function quickQMounted(data: { guidedStep?: unknown }): boolean {
	return !data.guidedStep;
}

/**
 * Full Q needs no shortcut to itself, the consent page must not be covered, and
 * group chat keeps its composer where the button would sit.
 */
export function quickQAllowedOn(pathname: string): boolean {
	return !/^\/(assistant|ai-consent)(\/|$)|^\/groups\/./.test(pathname);
}
