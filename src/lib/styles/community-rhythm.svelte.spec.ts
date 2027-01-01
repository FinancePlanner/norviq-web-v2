import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import '../../routes/layout.css';

const app = vi.hoisted(() => ({
	page: {
		data: {
			locale: 'en',
			social: { enabled: true, leaderboards: true, achievements: true, activityFeed: true }
		},
		url: new URL('http://localhost/'),
		form: null,
		status: 200
	}
}));
vi.mock('$app/state', () => app);

import { SegmentedControl } from '#lib/components/norviq/index.js';
import { PanelHeader } from '#lib/components/norviq/vigil/index.js';
import { LONG } from './__fixtures__/community';
import { pages } from './__fixtures__/community-pages';
import { inkLines } from './ink-lines';

const { innerWidth, innerHeight } = window;
const realFetch = window.fetch.bind(window);
/** The European bank picker asks for its banks when it mounts. */
beforeEach(() => {
	vi.spyOn(window, 'fetch').mockImplementation((input, init) =>
		String(input instanceof Request ? input.url : input).includes('/settings/banks/institutions')
			? Promise.resolve(Response.json({ institutions: [] }))
			: realFetch(input, init)
	);
});
afterEach(async () => {
	cleanup();
	vi.restoreAllMocks();
	app.page.data.locale = 'en';
	document.documentElement.classList.remove('dark');
	document.documentElement.removeAttribute('data-theme');
	document.body.removeAttribute('style');
	await page.viewport(innerWidth, innerHeight);
});

/** The app shell takes 16px at each side on a phone, and the sidebar on a desktop. */
async function show(width: number, name: string) {
	await page.viewport(width, 900);
	document.body.style.padding = width < 768 ? '16px' : '32px 32px 32px 288px';
	render(...pages[name]);
}

const all = <T extends Element = HTMLElement>(
	selector: string,
	within: Element | Document = document
) => [...within.querySelectorAll<T & HTMLElement>(selector)];
const one = (selector: string, within: Element | Document = document) => all(selector, within)[0];
const rect = (el: Element) => el.getBoundingClientRect();
const textBox = (el: Node) => {
	const range = document.createRange();
	range.selectNodeContents(el);
	return range.getBoundingClientRect();
};
const byText = (selector: string, text: string) =>
	all(selector).find((el) => el.textContent?.trim() === text)!;
const heading = (text: string) => byText('h1, h2, h3', text);
const cardOf = (el: Element) => el.closest<HTMLElement>('.glass-card, .dash-panel')!;
/** Room between two boxes, whichever way they stand to each other. */
const between = (a: Element, b: Element) => {
	const x = rect(a),
		y = rect(b);
	return Math.round(
		Math.max(y.top - x.bottom, x.top - y.bottom, y.left - x.right, x.left - y.right)
	);
};
/** 16px on a phone, 20px from 768px: the padding inside a card, and the room between two. */
const pad = (width: number) => (width < 768 ? 16 : 20);
const sideways = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
/** From the card's outer edge to where something inside it starts: its 1px border and one padding. */
const inset = (el: Element) => Math.round(textBox(el).left - rect(cardOf(el)).left) - 1;

/** Text that leaves its card or the bordered box around it. A box that cuts or scrolls is fine. */
function stickingOut(): string[] {
	const found: string[] = [];
	for (const card of all('.glass-card, .dash-panel')) {
		const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (!node.textContent?.trim()) continue;
			if (node.parentElement!.closest('.sr-only, option')) continue;
			let box = node.parentElement!;
			let cut = false;
			for (let up: Element = box; up !== card; up = up.parentElement!)
				if (/auto|scroll|hidden/.test(getComputedStyle(up).overflowX)) cut = true;
			while (box !== card && parseFloat(getComputedStyle(box).borderRightWidth) === 0)
				box = box.parentElement!;
			if (cut || rect(box).width <= 1) continue;
			if (textBox(node).right > rect(box).right + 1)
				found.push(node.textContent.trim().slice(0, 30));
		}
	}
	return found;
}
/** Texts and controls that lie on top of each other inside a row. */
function overlaps(row: string): string[] {
	const found: string[] = [];
	for (const el of all(row)) {
		const parts = all('.nq-row-body > *, .nq-row-trailing *:is(a, button)', el);
		parts.forEach((a, i) =>
			parts.slice(i + 1).forEach((b) => {
				if (a.contains(b) || b.contains(a)) return;
				const x = /auto|scroll|hidden/.test(getComputedStyle(a).overflowX) ? rect(a) : textBox(a);
				const y = rect(b);
				if (
					x.left < y.right - 1 &&
					y.left < x.right - 1 &&
					x.top < y.bottom - 1 &&
					y.top < x.bottom - 1
				)
					found.push(`${a.textContent?.trim().slice(0, 20)} / ${b.textContent?.trim()}`);
			})
		);
	}
	return found;
}
/** Contrast of an element's text against everything painted behind it. */
const contrast = (el: Element) => {
	const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
	const paint = (colour: string) => {
		canvas.fillStyle = colour;
		canvas.fillRect(0, 0, 1, 1);
	};
	const luminance = () => {
		const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => {
			const c = v / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const chain: Element[] = [];
	for (let up: Element | null = el; up; up = up.parentElement) chain.unshift(up);
	paint(getComputedStyle(document.body).backgroundColor);
	for (const node of chain) paint(getComputedStyle(node).backgroundColor);
	const behind = luminance();
	paint(getComputedStyle(el).color);
	const ink = luminance();
	return (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05);
};

const WIDTHS = [390, 1440];
/** The pages that have a title with something under it. */
const TITLED = new Set([
	'admin',
	'groups',
	'shortInvitation',
	'groupSettings',
	'achievements',
	'editProfile'
]);

describe('long names and Portuguese', () => {
	it.each(Object.keys(pages))('%s keeps everything inside its card', async (name) => {
		app.page.data.locale = 'pt-PT';
		for (const width of [320, 390, 1440]) {
			await show(width, name);
			expect(sideways(), `${width}`).toBeLessThanOrEqual(0);
			expect(stickingOut(), `${width}`).toEqual([]);
			cleanup();
		}
	});

	it.each(['friends', 'leaderboard'])('%s keeps names clear of the buttons', async (name) => {
		for (const width of [320, 390]) {
			await show(width, name);
			expect(overlaps('.nq-row'), `${width}`).toEqual([]);
			cleanup();
		}
	});
});

describe('under a title', () => {
	it.each(Object.keys(pages))('%s leaves room before what follows', async (name) => {
		await show(390, name);
		let measured = 0;
		for (const title of all('.glass-card .nq-panel-title, .nq-panel-title:first-child')) {
			const next = title.nextElementSibling;
			// A description line belongs to its title; a control beside it is not under it.
			if (!next || next.matches('.nq-panel-desc, p.text-muted-foreground')) continue;
			if (!rect(next).height || rect(next).left >= rect(title).right) continue;
			const top = next.matches('.glass-card')
				? rect(next).top
				: textBox(next.querySelector('li p') ?? next).top;
			measured++;
			const room = Math.round(top - rect(title).bottom);
			expect(room, title.textContent).toBeGreaterThanOrEqual(8);
		}
		// A page that loses its titles must not pass by measuring nothing.
		expect(measured > 0, `${measured} titles measured`).toBe(TITLED.has(name));
	});
});

describe('rows with buttons', () => {
	it('gives a long name room, with the buttons under it on a phone', async () => {
		for (const width of [320, 390]) {
			await show(width, 'friends');
			for (const body of all('.nq-row-body').filter((el) => el.textContent.includes(LONG)))
				expect(rect(body).width, `${width}`).toBeGreaterThanOrEqual(128);
			cleanup();
		}
	});

	it.each(['friends', 'search', 'xCallback', 'facebookCallback', 'leaderboard'])(
		'%s keeps a long name beside its initials',
		async (name) => {
			for (const width of [320, 390]) {
				await show(width, name);
				for (const row of all('.nq-row'))
					expect(rect(one('.nq-row-body', row)).top, `${width}`).toBeLessThan(
						rect(one('.nq-row-icon', row)).bottom
					);
				cleanup();
			}
		}
	);

	it('leaves a member’s name readable beside the buttons', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [320, 390]) {
			await show(width, 'groupSettings');
			const name = one('[data-group-members] li > span');
			expect(rect(name).width, `${width}`).toBeGreaterThanOrEqual(128);
			cleanup();
		}
	});

	it('wraps a long name in the list of friends to invite', async () => {
		await show(320, 'groupSettings');
		const list = one('[data-invite-friends]');
		expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
	});

	it('keeps a bank’s state on one line beside a long name', async () => {
		for (const width of [320, 390]) {
			await show(width, 'banks');
			const state = byText('#bank-connections li span', 'Active');
			expect(rect(state).height, `${width}`).toBeLessThan(24);
			cleanup();
		}
	});
});

describe('one padding per card', () => {
	const rows = [
		['boards', '[data-board-card] p'],
		['board', '[data-post-row] > :first-child'],
		['activity', '[data-activity-row] .font-medium'],
		['groups', '[data-groups-invitations] .groups-tile'],
		['groups', '[data-group-row] .groups-tile'],
		['discover', '[data-discover-row] .groups-tile'],
		['admin', '[data-report] p'],
		['admin', '[data-sanction] p']
	] as const;

	it.each(rows)('%s: %s starts one padding in', async (name, selector) => {
		for (const width of WIDTHS) {
			await show(width, name);
			const el = one(selector);
			const left = el.matches('div, form, span') ? rect(el).left : textBox(el).left;
			expect(Math.round(left - rect(cardOf(el)).left) - 1, `${width}`).toBe(pad(width));
			cleanup();
		}
	});

	it.each(['Open reports', 'Mutes and bans'])('%s starts one padding down', async (title) => {
		for (const width of WIDTHS) {
			await show(width, 'admin');
			const el = heading(title);
			expect(inset(el), `${width}`).toBe(pad(width));
			expect(Math.round(rect(el).top - rect(cardOf(el)).top) - 1, `${width}`).toBe(pad(width));
			cleanup();
		}
	});

	it('does not pad a folded settings section twice', async () => {
		for (const width of WIDTHS) {
			await show(width, 'integrations');
			for (const title of all('.collapsible-section-summary .text-body'))
				expect(inset(title), `${width}`).toBe(pad(width));
			const note = one('details[open] [role="note"]');
			expect(Math.round(rect(note).left - rect(cardOf(note)).left) - 1).toBe(pad(width));
			cleanup();
		}
	});
});

describe('the room between cards', () => {
	it.each([
		['boards', () => [cardOf(one('[data-board-card]')), cardOf(heading('Start a board'))]],
		['activity', () => [cardOf(one('[data-activity-row]')), cardOf(heading('Push notifications'))]],
		['admin', () => [cardOf(heading('Mute or ban')), cardOf(heading('Open reports'))]],
		['admin', () => [cardOf(heading('Open reports')), cardOf(heading('Mutes and bans'))]],
		['groupSettings', () => [cardOf(heading('Notifications')), cardOf(heading('Invite friends'))]],
		['notifications', () => all('article')],
		['export', () => all('article')],
		['about', () => all('a.settings-about-link')],
		['achievements', () => all('.achievement-card')]
	])('%s is one card gap', async (name, cards) => {
		for (const width of WIDTHS) {
			await show(width, name);
			const [a, b] = cards();
			expect(between(a, b), `${width}`).toBe(pad(width));
			cleanup();
		}
	});

	it('is the same between the badges', async () => {
		for (const width of WIDTHS) {
			await show(width, 'badges');
			const [a, b] = all('.badge-card');
			expect(between(a, b), `${width}`).toBe(pad(width));
			cleanup();
		}
	});
});

describe('readable in both themes', () => {
	const cases = [
		['board', () => byText('a[aria-current="page"]', 'New')],
		['board', () => byText('nav a', 'Ask')],
		['board', () => byText('[data-post-row] span', 'norviq')],
		['board', () => byText('[data-post-row] a', '2 new')],
		['board', () => one('[data-post-row] button')],
		['boards', () => one('[data-boards-activity-link] span')],
		['post', () => byText('[data-comment] span', 'norviq')]
	] as const;

	it.each(cases)('%s: marked text reaches 4.5 to 1', async (name, el) => {
		for (const theme of ['light', 'dark']) {
			document.documentElement.classList.toggle('dark', theme === 'dark');
			document.documentElement.setAttribute('data-theme', theme);
			await show(390, name);
			// The glyph of a button is drawn in its own colour.
			const target = el();
			expect(contrast(target), `${theme} ${target.textContent}`).toBeGreaterThanOrEqual(4.5);
			cleanup();
		}
	});
});

describe('buttons side by side', () => {
	it('are one height on the post form', async () => {
		for (const width of WIDTHS) {
			await show(width, 'submit');
			const post = byText('form button[type="submit"]', 'Post');
			const cancel = byText('form a', 'Cancel');
			expect(rect(post).height, `${width}`).toBe(rect(cancel).height);
			cleanup();
		}
	});
});

describe('a warning title', () => {
	it('keeps the account removal title in the danger colour', async () => {
		await show(390, 'editProfile');
		const title = byText('.glass-card p', 'Delete account');
		const plain = byText('.glass-card p', 'Passkeys');
		expect(getComputedStyle(title).color).not.toBe(getComputedStyle(plain).color);
	});
});

describe('fields and their buttons', () => {
	it.each([
		['discover', 'form[role="search"]'],
		['groups', 'form[action="/groups/join"]'],
		['invite', '.nq-panel-header + div']
	])('%s: a field and its button are one height', async (name, form) => {
		await show(1440, name);
		const field = rect(one(`${form} input`));
		const button = rect(one(`${form} button`));
		expect(button.height).toBe(field.height);
		expect(Math.round(button.bottom)).toBe(Math.round(field.bottom));
	});

	it('keeps the settings cards one card gap apart in the index', async () => {
		for (const width of WIDTHS) {
			await page.viewport(width, 900);
			document.body.innerHTML = `<nav class="settings-card-grid"><a class="settings-link-card glass-card">One</a><a class="settings-link-card glass-card">Two</a><a class="settings-link-card glass-card">Three</a></nav>`;
			const [a, b, c] = all('a');
			expect(between(a, b), `${width}`).toBe(pad(width));
			expect(between(a, width < 760 ? b : c)).toBe(pad(width));
			document.body.innerHTML = '';
		}
	});
});

describe('lines', () => {
	it.each(Object.keys(pages))('%s draws none in the colour of its text', async (name) => {
		await show(1440, name);
		expect(inkLines()).toEqual([]);
	});
});

describe('titles', () => {
	const look = (el: Element) => {
		const { fontSize, fontWeight, fontFamily, lineHeight } = getComputedStyle(el);
		return { fontSize, fontWeight, fontFamily, lineHeight };
	};
	/** What the shared panel header gives its title, read on the same screen. */
	async function panelTitle() {
		await page.viewport(1440, 900);
		render(PanelHeader, { id: 'reference', title: 'Reference' });
		const found = look(heading('Reference'));
		cleanup();
		return found;
	}

	it.each([
		['admin', ['Mute or ban', 'Open reports']],
		['groupSettings', ['Notifications', 'Details', 'Leave']],
		['export', ['New export', 'Recent exports']],
		['notifications', ['Upcoming earnings']],
		['banks', ['Connected banks']],
		['connectable', ['Connect your agent', 'Active tokens']]
	])('%s writes its card titles as the shared panel header does', async (name, titles) => {
		const shared = await panelTitle();
		await show(1440, name);
		for (const title of titles) expect(look(heading(title)), title).toEqual(shared);
	});

	it('writes a card’s only name the same way', async () => {
		const shared = await panelTitle();
		await show(1440, 'appearance');
		expect(look(byText('.glass-card p', 'Appearance'))).toEqual(shared);
	});

	it('puts a notification’s kind under its title, not over it', async () => {
		await show(390, 'notifications');
		const article = one('article');
		const kind = byText('article p', 'earnings');
		expect(rect(kind).top).toBeGreaterThanOrEqual(rect(all('h2', article)[0]).bottom);
	});
});

describe('a short name', () => {
	it('keeps the request buttons on its line', async () => {
		await show(390, 'shortRequests');
		const row = one('.friend-requests-list .nq-row');
		expect(rect(one('.nq-row-trailing', row)).top).toBeLessThan(
			rect(one('.nq-row-body', row)).bottom
		);
	});
});

describe('a friendship note beside a panel title', () => {
	it.each([
		['profileFriends', 'Friends'],
		['profileRequested', 'Requested']
	])('%s is not written in gold', async (name, note) => {
		for (const theme of ['light', 'dark']) {
			document.documentElement.classList.toggle('dark', theme === 'dark');
			document.documentElement.setAttribute('data-theme', theme);
			await show(390, name);
			const muted = document.body.appendChild(document.createElement('span'));
			muted.className = 'text-muted-foreground';
			expect(getComputedStyle(byText('[id^="friend-action-"] span', note)).color).toBe(
				getComputedStyle(muted).color
			);
			muted.remove();
			cleanup();
		}
	});
});

describe('the new channel row', () => {
	it('puts its button under the field and the note, not beside the note', async () => {
		for (const width of [640, 1440]) {
			await show(width, 'groupSettings');
			const form = one('form[action$="/channels"]');
			const item = rect(form.firstElementChild!);
			expect(rect(one('button', form)).top, `${width}`).toBeGreaterThanOrEqual(item.bottom);
			cleanup();
		}
	});
});

describe('the leaderboard tabs', () => {
	it('stay inside the page in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [320, 390]) {
			await show(width, 'leaderboard');
			for (const tabs of all('.segmented-control')) {
				expect(tabs.scrollWidth, `${width}`).toBeLessThanOrEqual(tabs.clientWidth);
				expect(rect(tabs).right, `${width}`).toBeLessThanOrEqual(width - 16);
			}
			cleanup();
		}
	});
});

describe('a bank transaction to review', () => {
	it('keeps its pillar and buttons inside the row in Portuguese', async () => {
		app.page.data.locale = 'pt-PT';
		for (const width of [320, 390]) {
			await show(width, 'banksReview');
			const form = one('form[action="?/import"]');
			const row = rect(form.closest('li')!);
			for (const control of all('select, button', form)) {
				expect(rect(control).right, `${width} ${control.textContent}`).toBeLessThanOrEqual(
					row.right - 16
				);
				expect(control.scrollWidth).toBeLessThanOrEqual(control.clientWidth);
			}
			cleanup();
		}
	});
});

describe('names and counts in a row', () => {
	it.each([
		['board', () => byText('[data-post-row] span', 'norviq')],
		['board', () => byText('[data-post-row] a', '2 new')],
		['post', () => byText('[data-comment] span', 'norviq')]
	])('%s writes them in ink, keeping gold for actions and the selected place', async (name, el) => {
		await show(390, name);
		const ink = document.body.appendChild(document.createElement('span'));
		ink.className = 'text-foreground';
		expect(getComputedStyle(el()).color).toBe(getComputedStyle(ink).color);
		ink.remove();
	});
});

describe('a folded settings section', () => {
	const pagesWithSections = ['integrations', 'banksReview', 'connectable'];

	it.each(pagesWithSections)('%s: the whole header opens and closes it', async (name) => {
		for (const width of [320, 1440]) {
			await show(width, name);
			const headers = all('.collapsible-section > summary');
			expect(headers.length).toBeGreaterThan(0);
			for (const header of headers) {
				const box = rect(header),
					card = rect(header.parentElement!);
				expect(
					[box.left - card.left, card.right - box.right, box.top - card.top].map(Math.round),
					`${width} ${header.textContent}`
				).toEqual([1, 1, 1]);
				expect(box.height, `${width}`).toBeGreaterThanOrEqual(44);
			}
			cleanup();
		}
	});

	it.each(pagesWithSections)('%s: a focus ring inside is not cut off', async (name) => {
		for (const width of [320, 1440]) {
			await show(width, name);
			for (const section of all<HTMLDetailsElement>('.collapsible-section')) section.open = true;
			for (const body of all('.collapsible-section-body')) {
				const clip = rect(body);
				for (const control of all('a[href], button, input:not([type="hidden"]), select', body)) {
					const box = rect(control);
					if (!box.width) continue;
					const room = Math.min(
						box.left - clip.left,
						clip.right - box.right,
						box.top - clip.top,
						clip.bottom - box.bottom
					);
					expect(room, `${width} ${control.textContent}`).toBeGreaterThanOrEqual(4);
				}
				const top = Math.min(...[...body.children].map((el) => rect(el).top));
				expect(top - clip.top, `${width}`).toBeGreaterThanOrEqual(4);
			}
			cleanup();
		}
	});
});

describe('a row of a card list', () => {
	it.each(['board', 'boards', 'activity', 'groups', 'post'])(
		'%s: has the same room above and below its text',
		async (name) => {
			for (const width of WIDTHS) {
				await show(width, name);
				const rows = all('.card-line');
				expect(rows.length).toBeGreaterThan(0);
				for (const row of rows) {
					const box = rect(row);
					// A divider belongs to the edge of the row, not to its padding.
					const line = getComputedStyle(row);
					const inside = [...row.children].map(rect).filter((r) => r.height > 1);
					const above =
						Math.min(...inside.map((r) => r.top)) - box.top - parseFloat(line.borderTopWidth);
					const below =
						box.bottom -
						Math.max(...inside.map((r) => r.bottom)) -
						parseFloat(line.borderBottomWidth);
					expect(Math.round(above), `${width} ${row.textContent?.trim().slice(0, 20)}`).toBe(12);
					expect(Math.round(below), `${width}`).toBe(12);
				}
				// The card adds nothing of its own at its edges.
				const first = rows.filter((row) => row === row.parentElement!.firstElementChild);
				expect(first.length).toBeGreaterThan(0);
				expect(
					first.map((row) => Math.round(rect(row).top - rect(row.parentElement!).top))
				).toEqual(first.map(() => 1));
				// A card stretched by its column ends lower than its last row.
				const last = rows.filter((row) => row === row.parentElement!.lastElementChild);
				expect(last.map((row) => getComputedStyle(row.parentElement!).paddingBottom)).toEqual(
					last.map(() => '0px')
				);
				cleanup();
			}
		}
	);
});

describe('segmented tabs elsewhere', () => {
	it('stay on one line, shrinking their labels', async () => {
		await page.viewport(320, 900);
		render(SegmentedControl, {
			items: ['Money goals', 'Net worth', 'All holdings', 'Cash flow'].map((label, i) => ({
				label,
				path: `/s${i}`
			})),
			activePath: '/s0'
		});
		expect(new Set(all('.segmented-link').map((el) => Math.round(rect(el).top))).size).toBe(1);
	});
});
