/**
 * One hop between Message.svelte and the chart card. Message is in a chunk every
 * app route loads, and a direct import() would put the card's whole list of
 * files to preload there.
 */
export const load = async () => (await import('./components/ChartCard.svelte')).default;
