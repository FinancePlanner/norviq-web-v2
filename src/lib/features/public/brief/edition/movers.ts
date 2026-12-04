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

/**
 * The headline of the narrative item at the backend's 0-based index, or ''
 * when there is no such item: no index, no narrative, out of range, or an
 * item the page dropped as invalid.
 */
export function catalystHeadline(
	index: number | undefined,
	narrative: NarrativeDTO | null
): string {
	if (index === undefined || !Number.isInteger(index) || index < 0 || !narrative) return '';
	const item = narrative.items.find((it, pos) => (it.index ?? pos) === index);
	return item ? item.headline : '';
}

function moverVM(m: EditionMoverDTO, narrative: NarrativeDTO | null, lang: string): MoverVM {
	return {
		symbol: m.symbol,
		name: m.name,
		price: '$' + formatNumber(m.price, lang, 2),
		change: formatPercent(m.changePct, lang),
		direction: directionOf(m.changePct),
		catalyst: catalystHeadline(m.catalystItem, narrative)
	};
}

export function moversVM(
	movers: EditionMoversDTO | undefined,
	narrative: NarrativeDTO | null,
	lang: string,
	str: EditionStrings
): MoversVM | null {
	if (!movers) return null;
	const lists = (
		[
			{ id: 'gainers', title: str.gainers, rows: movers.gainers },
			{ id: 'losers', title: str.losers, rows: movers.losers }
		] as const
	)
		.map((l) => ({ ...l, rows: l.rows.map((m) => moverVM(m, narrative, lang)) }))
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
	const catalyst = m.catalyst
		? `<span class="mi-mover__catalyst">${esc(vm.catalystRef.replace('%s', () => m.catalyst))}</span>`
		: `<span class="mi-mover__catalyst mi-mover__catalyst--none">${esc(vm.catalystUnconfirmed)}</span>`;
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
