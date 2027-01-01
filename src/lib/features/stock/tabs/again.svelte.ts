// “Try again” for who does not see the page: where the focus stays when the button goes
// with its note, and what is said of how it ended.

import { getContext, setContext, tick } from 'svelte';
import { t } from '#lib/i18n/context.svelte.js';

/** What the stock page's live region says. */
export const said = $state({ text: '' });

let page = 0;
/** The page is that of another stock or tab: nothing asked for on the last one is told. */
export function leave() {
	page++;
	said.text = '';
}

type Place = () => HTMLElement | undefined;

/** The part of this page a note is in: of what is around it, the nearest still there. */
export function around(note: Element): Place {
	const asked = page;
	const places = [
		note.closest<HTMLElement>('section'),
		note.closest<HTMLElement>('section[aria-labelledby]'),
		note.parentElement
	];
	return () => (asked === page && places.find((place) => place?.isConnected)) || undefined;
}

/** Keeps the focus in a part whose button is gone, unless it is elsewhere by now. */
export async function stay(place: Place) {
	await tick();
	const part = place();
	if (!part || document.activeElement !== document.body) return;
	part.tabIndex = -1;
	part.style.outline = 'none';
	part.focus({ preventScroll: true });
}

/** Says, once, how asking for a part has ended. */
export async function tell(place: Place) {
	await tick();
	const part = place();
	if (part)
		said.text = part.querySelector('[data-trouble]')?.textContent ?? t('This part has loaded.');
}

const LATER = Symbol('later');
/** The part that somebody asked for again, until it is here. */
export interface Asked {
	place?: Place;
}
export const setLater = (asked: Asked) => setContext(LATER, asked);
export const getLater = () => getContext<Asked | undefined>(LATER);
