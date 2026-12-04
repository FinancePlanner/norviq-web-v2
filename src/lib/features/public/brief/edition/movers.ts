// The close edition's large-cap movers, rendered to HTML on the server.
//
// SvelteKit hydrates every component the page renders, so a movers
// component would ship its compiled template to the browser. The block has
// nothing to hydrate: map.ts builds its markup here and the page emits it
// with {@html}, so the client bundle does not grow. Every backend string
// goes through esc().
import { directionOf, formatNumber, formatPercent, formatTime } from './format.js';
import type { Direction, EditionMoverDTO, EditionMoversDTO, NarrativeDTO } from './types.js';
import type { EditionStrings } from './strings.js';

const LISBON = 'Europe/Lisbon';

export interface MoverVM {
	symbol: string;
	name: string;
	/** "$182.40" / "$182,40". */
	price: string;
	/** "+4.12%" / "−6,20%". */
	change: string;
	direction: Direction;
	/** The headline of the story the move is tied to; '' when unconfirmed. */
	catalyst: string;
	/** In-page link to that story ("#mi-story-2"); '' when there is none. */
	catalystHref: string;
}

export interface MoversVM {
	title: string;
	/** "US · as of 22:00 (Lisbon time)". */
	note: string;
	lists: { id: 'gainers' | 'losers'; title: string; rows: MoverVM[] }[];
	columns: { name: string; price: string; change: string };
	catalystRef: string;
	catalystUnconfirmed: string;
}

/** The id of the narrative story at the backend's 0-based index. */
export function storyAnchor(index: number): string {
	return `mi-story-${index}`;
}

/** The id of the page's "Earnings today" heading (BriefPage.svelte). */
export const EARNINGS_ANCHOR = 'mi-earnings-title';

export interface CatalystRef {
	/** The story's headline, or "Earnings today"; '' when unconfirmed. */
	text: string;
	/** "#mi-story-2" or "#mi-earnings-title"; '' when the page has no target. */
	href: string;
}

const UNCONFIRMED: CatalystRef = { text: '', href: '' };

/**
 * What a mover's catalystItem points at: the narrative item at the backend's
 * 0-based index. Unconfirmed when there is no such item: no index, no
 * narrative, out of range, an item the page dropped as invalid, or one
 * without a headline. A story links to itself; an earnings item links to
 * "Earnings today", because the page lists earnings from the legacy notes
 * and never draws the narrative's earnings items.
 */
export function catalystFor(
	index: number | undefined,
	narrative: NarrativeDTO | null,
	earningsShown: boolean,
	str: EditionStrings
): CatalystRef {
	if (index === undefined || !Number.isInteger(index) || index < 0 || !narrative) {
		return UNCONFIRMED;
	}
	const pos = narrative.items.findIndex((it, p) => (it.index ?? p) === index);
	const item = narrative.items[pos];
	if (!item || !item.headline) return UNCONFIRMED;
	if (item.kind === 'earnings') {
		return earningsShown
			? { text: str.earningsToday, href: '#' + EARNINGS_ANCHOR }
			: { text: item.headline, href: '' };
	}
	return { text: item.headline, href: '#' + storyAnchor(item.index ?? pos) };
}

function moverVM(
	m: EditionMoverDTO,
	narrative: NarrativeDTO | null,
	earningsShown: boolean,
	lang: string,
	str: EditionStrings
): MoverVM {
	const c = catalystFor(m.catalystItem, narrative, earningsShown, str);
	return {
		symbol: m.symbol,
		name: m.name,
		price: '$' + formatNumber(m.price, lang, 2),
		change: formatPercent(m.changePct, lang),
		direction: directionOf(m.changePct),
		catalyst: c.text,
		catalystHref: c.href
	};
}

export function moversVM(
	movers: EditionMoversDTO | undefined,
	narrative: NarrativeDTO | null,
	lang: string,
	str: EditionStrings,
	/** Whether the page renders "Earnings today", the target of an earnings catalyst. */
	earningsShown = false
): MoversVM | null {
	if (!movers) return null;
	const lists = (
		[
			{ id: 'gainers', title: str.gainers, rows: movers.gainers },
			{ id: 'losers', title: str.losers, rows: movers.losers }
		] as const
	)
		.map((l) => ({
			...l,
			rows: l.rows.map((m) => moverVM(m, narrative, earningsShown, lang, str))
		}))
		.filter((l) => l.rows.length > 0);
	if (lists.length === 0) return null;
	const time = formatTime(movers.asOf, LISBON, lang);
	return {
		title: str.moversTitle,
		note: str.moversAsOf.replace('%t', () => time),
		lists,
		columns: { name: str.company, price: str.price, change: str.change },
		catalystRef: str.catalystRef,
		catalystUnconfirmed: str.catalystUnconfirmed
	};
}

const ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

/** Text and attribute values: backend strings are never markup. */
export function esc(s: string): string {
	return s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

function row(m: MoverVM, vm: MoversVM): string {
	const ref = esc(vm.catalystRef.replace('%s', () => m.catalyst));
	const catalyst = !m.catalyst
		? `<span class="mi-mover__catalyst mi-mover__catalyst--none">${esc(vm.catalystUnconfirmed)}</span>`
		: m.catalystHref
			? `<a class="mi-mover__catalyst mi-source" href="${esc(m.catalystHref)}">${ref}</a>`
			: `<span class="mi-mover__catalyst">${ref}</span>`;
	return (
		'<tr>' +
		`<th scope="row" class="font-normal"><span class="mi-mover__name">${esc(m.name)}</span>` +
		`<span class="mi-mover__meta"><span class="mi-ticker">${esc(m.symbol)}</span>${catalyst}</span></th>` +
		`<td>${esc(m.price)}</td>` +
		`<td class="mi-move mi-${m.direction}">${esc(m.change)}</td>` +
		'</tr>'
	);
}

/** The block's markup, '' without one. One <section>, no nested sections. */
export function moversHTML(vm: MoversVM | null): string {
	if (!vm) return '';
	const c = vm.columns;
	const head =
		'<thead class="sr-only"><tr>' +
		`<th scope="col">${esc(c.name)}</th><th scope="col">${esc(c.price)}</th><th scope="col">${esc(c.change)}</th>` +
		'</tr></thead>';
	const lists = vm.lists
		.map(
			(l) =>
				'<div class="mi-asset-section">' +
				`<h3 id="mi-movers-${l.id}" class="mi-label">${esc(l.title)}</h3>` +
				`<table class="mi-table mi-movers__table" aria-labelledby="mi-movers-${l.id}">${head}<tbody>` +
				l.rows.map((m) => row(m, vm)).join('') +
				'</tbody></table></div>'
		)
		.join('');
	return (
		'<section class="mi-movers" aria-labelledby="mi-movers-title">' +
		`<h2 id="mi-movers-title" class="mi-section-title">${esc(vm.title)} <span class="mi-section-note">${esc(vm.note)}</span></h2>` +
		lists +
		'</section>'
	);
}
