import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import '../../routes/layout.css';

const app = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('http://localhost/'), form: null, status: 200 }
}));
vi.mock('$app/state', () => app);
vi.mock('$app/navigation', () => ({
	goto: vi.fn<() => void>(),
	preloadData: vi.fn<() => void>(),
	invalidate: vi.fn<() => void>(),
	invalidateAll: vi.fn<() => void>(),
	afterNavigate: vi.fn<() => void>(),
	beforeNavigate: vi.fn<() => void>(),
	onNavigate: vi.fn<() => void>(),
	replaceState: vi.fn<() => void>(),
	pushState: vi.fn<() => void>(),
	refreshAll: vi.fn<() => void>()
}));
const query = vi.hoisted(() => ({ data: undefined as unknown, isError: false }));
vi.mock('@tanstack/svelte-query', () => ({ createQuery: () => query }));

import * as f from './__fixtures__/markets';
import { inkLines } from './ink-lines';
import Markets from '../../routes/(app)/markets/+page.svelte';
import Congress from '../../routes/(app)/markets/congress/+page.svelte';
import Sentiment from '../../routes/(app)/markets/sentiment/+page.svelte';
import Earnings from '../../routes/(app)/markets/earnings/+page.svelte';
import Economy from '../../routes/(app)/economy/[[section]]/+page.svelte';
import CryptoPage from '#lib/features/planning-tools/crypto/CryptoPage.svelte';
import CoinPage from '#lib/features/planning-tools/crypto/CoinPage.svelte';
import Holding from '../../routes/(app)/crypto/portfolio/holding/+page.svelte';
import Reports from '#lib/features/insights/reports/ReportsPage.svelte';
import Advanced from '../../routes/(app)/reports/advanced/+page.svelte';
import DeepDive from '../../routes/(app)/reports/deep-dive/+page.svelte';
import DeepDiveReport from '../../routes/(app)/reports/deep-dive/[report]/+page.svelte';
import Research from '../../routes/(app)/research/+page.svelte';
import Memo from '../../routes/(app)/research/memos/[id]/+page.svelte';

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	cleanup();
	app.page.data.locale = 'en';
	document.documentElement.classList.remove('dark');
	document.body.removeAttribute('style');
	await page.viewport(innerWidth, innerHeight);
});

const settle = () =>
	new Promise((done) => {
		setTimeout(done, 60);
	});
/** The app shell takes 16px at each side on a phone, and the sidebar on a desktop. */
async function show(width: number, component: unknown, props: Record<string, unknown>) {
	await page.viewport(width, 900);
	document.body.style.padding = width < 768 ? '16px' : '32px 32px 32px 288px';
	// The pointer stays where the last spec clicked, and a card under it is lifted.
	await userEvent.hover(document.body, { position: { x: 1, y: 1 } });
	render(component as never, props as never);
	await settle();
	// Until its font is there, text is wider, and so can its card be. Laying it out asks for the font.
	document.body.getBoundingClientRect();
	await document.fonts.ready;
}

const overviewData = {
	data: {
		mood: Promise.resolve(null),
		overview: Promise.resolve(f.overview),
		headlines: Promise.resolve([])
	}
};
const economy = (section: string) => ({
	data: { title: 'Economy', vm: f.economy(section), news: Promise.resolve({ items: [] }) }
});
const crypto = (tab: string) => {
	query.data = { tf: '1d', resp: f.cryptoResponse };
	return { vm: f.crypto(tab) };
};

const sentimentRow = {
	symbol: 'NRG',
	detailURL: '/portfolio/nrg',
	badge: { label: 'Positive', scoreText: '+15', tone: 'positive', present: true },
	postCount: '23 headlines',
	volumeLabel: 'Far above normal',
	deltaLabel: '-22 vs yesterday',
	hasDelta: true,
	deltaUp: false
};
const sentiment = {
	data: {
		board: Promise.resolve({
			asOf: '2026-12-31',
			hasData: true,
			emptyReason: '',
			mostDiscussed: [sentimentRow],
			bullish: [sentimentRow],
			bearish: [],
			biggestSwings: [sentimentRow]
		})
	}
};

type Case = [string, unknown, () => Record<string, unknown>];
const PAGES: Case[] = [
	['markets', Markets, () => overviewData],
	['congress', Congress, () => ({ data: { vm: f.congress } })],
	['sentiment', Sentiment, () => sentiment],
	['earnings', Earnings, () => ({ data: { vm: f.earnings } })],
	['inflation', Economy, () => economy('inflation')],
	['your inflation', Economy, () => economy('personal')],
	['growth', Economy, () => economy('growth')],
	['policy watch', Economy, () => economy('fed')],
	['crypto', CryptoPage, () => crypto('overview')],
	['crypto markets', CryptoPage, () => crypto('market')],
	['crypto news', CryptoPage, () => crypto('news')],
	['crypto portfolio', CryptoPage, () => crypto('portfolio')],
	['coin', CoinPage, () => ({ vm: f.coinPage })],
	['holding', Holding, () => ({ data: { vm: f.holding }, form: null })],
	['reports', Reports, () => ({ vm: f.reports })],
	['reporting center', Advanced, () => ({ data: { vm: f.advanced } })],
	['deep dive', DeepDive, () => ({})],
	['deep dive report', DeepDiveReport, () => ({ data: { vm: f.deepDive } })],
	['research', Research, () => ({ data: { vm: f.research }, form: null })],
	['memo', Memo, () => ({ data: { vm: f.memo, aiConsentRequired: false } })]
];
const open = (name: string, width: number) => {
	const [, component, props] = PAGES.find(([n]) => n === name)!;
	return show(width, component, props());
};

const all = <T extends Element = HTMLElement>(
	selector: string,
	within: Element | Document = document
) => [...within.querySelectorAll<T & HTMLElement>(selector)];
const one = (selector: string) => all(selector)[0];
const rect = (el: Element) => el.getBoundingClientRect();
const byText = (selector: string, text: string) =>
	all(selector).find((el) => el.textContent?.trim() === text)!;
const heading = (text: string) => byText('h1, h2, h3', text);
const CARD = '.glass-card, .dash-panel';
const cardOf = (text: string) => heading(text).closest<HTMLElement>(CARD)!;
/** Room between two boxes, whichever way they stand to each other. */
const between = (a: Element, b: Element) => {
	const x = rect(a),
		y = rect(b);
	return Math.round(
		Math.max(y.top - x.bottom, x.top - y.bottom, y.left - x.right, x.left - y.right)
	);
};
/** 16px on a phone, 20px from 768px: the padding inside a card, and the room between two. */
const cardGap = (width: number) => (width < 768 ? 16 : 20);
const sideways = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
const scrolls = (el: Element) => /auto|scroll|hidden/.test(getComputedStyle(el).overflowX);
const words = (node: Node) => {
	const range = document.createRange();
	range.selectNodeContents(node);
	return range.getBoundingClientRect();
};
/** Elements outside their card, and text outside its own box. */
function stickingOut(): string[] {
	const found: string[] = [];
	const root = one('.app-page-content');
	for (const el of all('*', root)) {
		if (!rect(el).width || el.closest('svg, .sr-only')) continue;
		let up = el.parentElement!;
		while (up !== root && !scrolls(up)) up = up.parentElement!;
		if (up !== root || scrolls(el)) continue;
		const card = el.closest(CARD) ?? root;
		if (rect(el).right > rect(card).right + 1)
			found.push(`${el.tagName} ${el.textContent?.trim().slice(0, 30)}`);
		if (getComputedStyle(el).display === 'inline') continue;
		for (const node of el.childNodes)
			if (node.nodeType === 3 && node.textContent?.trim() && words(node).right > rect(el).right + 1)
				found.push(`text ${node.textContent.trim().slice(0, 30)}`);
	}
	return found;
}
const lines = (el: Element) => {
	const range = document.createRange();
	range.selectNodeContents(el);
	return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
};
/** Contrast of a colour of an element, its text's or another, against all painted behind it. */
const contrast = (el: Element, colour = getComputedStyle(el).color) => {
	const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
	const paint = (fill: string) => {
		canvas.fillStyle = fill;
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
	// Text that lets its background through is as pale as it looks.
	canvas.globalAlpha = chain.reduce((a, node) => a * Number(getComputedStyle(node).opacity), 1);
	paint(colour);
	const ink = luminance();
	return (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05);
};
const text = () => document.body.innerText;

describe('a phone, in Portuguese', () => {
	it.each(PAGES)('%s keeps everything on the screen and in its box', async (name) => {
		app.page.data.locale = 'pt-PT';
		for (const width of [320, 390]) {
			await open(name, width);
			expect(sideways(), `${width}`).toBeLessThanOrEqual(0);
			// The shell clips what is too wide, so the page alone would not tell.
			const right = all(CARD).map((card) => Math.round(rect(card).right));
			expect(Math.max(0, ...right), `${width}`).toBeLessThanOrEqual(width - 16);
			expect(stickingOut(), `${width}`).toEqual([]);
			cleanup();
		}
	});

	it.each(['inflation', 'crypto', 'reports', 'reporting center', 'deep dive'])(
		'%s shows every tab whole, each label on one line',
		async (name) => {
			app.page.data.locale = 'pt-PT';
			for (const width of [320, 390]) {
				await open(name, width);
				const nav = one('nav.segmented-control');
				expect(nav.scrollWidth - nav.clientWidth, `${width}`).toBe(0);
				for (const tab of all('a', nav)) {
					expect(lines(tab), `${width} ${tab.textContent?.trim()}`).toBe(1);
					expect(rect(tab).right).toBeLessThanOrEqual(rect(nav).right + 1);
				}
				cleanup();
			}
		}
	);
});

describe('cards', () => {
	/** The least room between any two cards, and the most room between neighbours. */
	const rooms = (selector = CARD) => {
		const cards = all(selector).filter((c) => rect(c).height && !c.parentElement!.closest(CARD));
		const found: number[] = [];
		for (const a of cards) {
			const near = cards.filter((b) => b !== a).map((b) => between(a, b));
			if (near.length) found.push(Math.min(...near));
		}
		return found;
	};

	it.each(['reporting center', 'research'])(
		'%s: columns do not touch below their breakpoint',
		async (name) => {
			for (const width of [320, 390, 800]) {
				await open(name, width);
				const [main, aside] = all('.vigil-command-split > *');
				expect(between(main, aside), `${width}`).toBe(cardGap(width));
				expect(Math.min(...rooms()), `${width}`).toBeGreaterThanOrEqual(cardGap(width));
				cleanup();
			}
		}
	);

	it.each([
		['markets', 'Top gainers', 'Top losers'],
		['crypto', 'Your crypto', 'Market snapshot'],
		['crypto markets', 'Top performers', 'Worst performers'],
		['inflation', 'Gauges', 'Top movers'],
		['reports', 'Net worth', 'Quick stats'],
		['deep dive', 'Calendar Performance', 'Sector Allocation']
	])('%s stands neighbours one card gap apart', async (name, a, b) => {
		for (const width of [390, 1440]) {
			await open(name, width);
			const first = heading(a) ?? byText('h2, h3', a);
			const x = first.closest(CARD)!,
				y = heading(b).closest(CARD)!;
			expect(between(x, y), `${width}`).toBe(cardGap(width));
			cleanup();
		}
	});

	it('are one card gap apart in the lists of research and of a memo', async () => {
		for (const width of [390, 1440]) {
			await open('research', width);
			const notes = [cardOf('Deliveries turn a profit'), cardOf('Supply')];
			expect(between(notes[0], notes[1]), `notes ${width}`).toBe(cardGap(width));
			const memos = [cardOf('Services carry the margin'), cardOf('Cloud growth')];
			expect(between(memos[0], memos[1]), `memos ${width}`).toBe(cardGap(width));
			cleanup();
			await open('memo', width);
			expect(between(cardOf('Your mark'), cardOf('Business')), `memo ${width}`).toBe(
				cardGap(width)
			);
			cleanup();
		}
	});

	it('are one card gap apart under the reporting center’s columns', async () => {
		for (const width of [390, 1440]) {
			await open('reporting center', width);
			expect(between(cardOf('Schedules'), cardOf('Generated files')), `${width}`).toBe(
				cardGap(width)
			);
			cleanup();
		}
	});

	it('of a report row end at the same height', async () => {
		await open('reports', 1440);
		const a = cardOf('Net worth'),
			b = cardOf('Quick stats');
		expect(Math.round(rect(a).height)).toBe(Math.round(rect(b).height));
	});

	it('do not lift or bounce when they do nothing', async () => {
		await open('reports', 1440);
		const card = cardOf('Net worth');
		await userEvent.hover(card);
		await settle();
		await new Promise((done) => {
			setTimeout(done, 400);
		});
		expect(new DOMMatrixReadOnly(getComputedStyle(card).transform).m42).toBe(0);
		expect(all('.spring-pop')).toEqual([]);
		// The figure is the figure, from the first frame.
		expect(text()).toContain('$18,045.69');
		await page.getByRole('button', { name: 'Customize' }).click();
		const row = one('.reports-customize-row');
		await userEvent.hover(row);
		await new Promise((done) => {
			setTimeout(done, 400);
		});
		expect(new DOMMatrixReadOnly(getComputedStyle(row).transform).m42).toBe(0);
	});
});

describe('the insight cards on Reports', () => {
	const look = (el: Element) => {
		const s = getComputedStyle(el);
		return [s.transform, s.boxShadow, s.borderColor];
	};

	it('do not react to the pointer', async () => {
		await open('reports', 1440);
		const cards = all('.report-insights-stack .dash-panel');
		expect(cards).toHaveLength(3);
		for (const card of cards) {
			card.style.transition = 'none';
			const idle = look(card);
			await userEvent.hover(card);
			await settle();
			expect(look(card), card.textContent.trim().slice(0, 30)).toEqual(idle);
			await userEvent.unhover(card);
		}
	});
});

describe('the sentiment cards', () => {
	it('have the padding and the room of every other card', async () => {
		for (const width of [390, 1440]) {
			await open('sentiment', width);
			const card = (title: string) => heading(title).parentElement!.parentElement!;
			const pad = `${cardGap(width)}px`;
			expect(getComputedStyle(heading('Most in the news').parentElement!).paddingLeft).toBe(pad);
			expect(between(card('Most in the news'), card('Biggest swings'))).toBe(cardGap(width));
			cleanup();
		}
	});
});

describe('lines', () => {
	it.each(PAGES)('%s draws none in the colour of its text', async (name) => {
		await open(name, 1440);
		expect(inkLines()).toEqual([]);
	});
});

describe('titles', () => {
	// The crypto holding is left out: opened as a page of its own, it is a form alone.
	const titled = PAGES.map(([name]) => name).filter((name) => name !== 'holding');
	it.each(titled)('%s leaves no level out', async (name) => {
		await open(name, 1440);
		const levels = all('h1, h2, h3, h4').map((el) => Number(el.tagName[1]));
		expect(levels[0]).toBe(1);
		expect(levels.filter((level, i) => level > (levels[i - 1] ?? 1) + 1)).toEqual([]);
	});

	it('names every panel of inflation by its title', async () => {
		await open('inflation', 1440);
		const panels = all('section[aria-labelledby]');
		expect(panels.length).toBeGreaterThan(3);
		for (const panel of panels)
			expect(document.getElementById(panel.getAttribute('aria-labelledby')!)).not.toBeNull();
	});

	const sizes = (titles: string[]) =>
		Object.fromEntries(titles.map((t) => [t, getComputedStyle(heading(t)).fontSize]));

	it.each([
		['sentiment', ['Most in the news', 'Biggest swings']],
		['markets', ['Top gainers', 'Top losers', 'Economy headlines']],
		['earnings', ['Mon', 'Tue']],
		['inflation', ['Headline inflation', 'Gauges', 'Economy headlines']],
		[
			'your inflation',
			['Your spending-weighted rate', 'Expense coverage', 'What drives your rate']
		],
		['policy watch', ['Federal Reserve']],
		['crypto markets', ['Heat-map', 'Top performers', 'All-time highs']],
		['crypto news', ['Crypto news']],
		['crypto portfolio', ['Crypto portfolio']],
		['reporting center', ['Report templates', 'New template', 'Schedules', 'Generated files']],
		['deep dive', ['Calendar Performance', 'Sector Allocation']],
		['research', ['Saved memos', 'Notes', 'Deliveries turn a profit', 'New note']],
		['memo', ['Your mark', 'Business', "Q's view"]]
	] as const)('%s writes its card titles in one size', async (name, titles) => {
		await open(name, 1440);
		expect(sizes([...titles])).toEqual(Object.fromEntries(titles.map((t) => [t, '17px'])));
	});

	it('puts the symbol and the date of a note under its title', async () => {
		await open('research', 390);
		const under = (title: string, line: string) => {
			const el = all('p, div', cardOf(title)).find((p) => p.textContent?.trim().startsWith(line))!;
			expect(rect(el).top, title).toBeGreaterThanOrEqual(rect(heading(title)).bottom);
		};
		under('Deliveries turn a profit', 'GRAB');
		under('Services carry the margin', 'AAPL');
	});
});

describe('around the titles of research', () => {
	it('keeps the sections apart and the new note form off its title', async () => {
		for (const width of [390, 1440]) {
			await open('research', width);
			const above = heading('Notes').previousElementSibling!;
			expect(Math.round(rect(heading('Notes')).top - rect(above).bottom), `${width}`).toBe(24);
			const title = heading('New note');
			const first = title.nextElementSibling!;
			expect(Math.round(rect(first).top - rect(title).bottom), `${width}`).toBe(16);
			cleanup();
		}
	});
});

describe('a crypto holding', () => {
	it('stays one line where there is room for it', async () => {
		app.page.data.locale = 'pt-PT';
		await open('crypto portfolio', 390);
		const amount = one('.nq-row-value'),
			button = one('.nq-row button');
		expect(rect(button).left).toBeGreaterThanOrEqual(rect(amount).right);
	});
});

describe('the crypto heat-map title', () => {
	it('is not squeezed into a column by its note on a phone', async () => {
		app.page.data.locale = 'pt-PT';
		await open('crypto markets', 390);
		const title = one('#crypto-heatmap-title');
		expect(rect(title).height).toBeLessThan(2 * parseFloat(getComputedStyle(title).lineHeight));
	});
});

describe('dates', () => {
	const iso = /\d{4}-\d{2}-\d{2}/;

	it.each(['markets', 'inflation', 'policy watch', 'reporting center'])(
		'%s writes no raw date',
		async (name) => {
			await open(name, 390);
			expect(text()).not.toMatch(iso);
		}
	);

	it('writes the date of a memo source readably', async () => {
		await open('memo', 390);
		expect(text()).toContain('AAPL, 4 Mar 2026');
		expect(text()).not.toMatch(iso);
	});

	it('writes the days of the calendar report readably', async () => {
		await show(390, DeepDiveReport, { data: { vm: f.calendarReport } });
		expect(text()).toContain('30 Sep 2026');
		expect(text()).not.toMatch(iso);
	});

	it('keeps the day and the time as they came', async () => {
		await open('markets', 390);
		expect(text()).toContain('As of 1 Jan 2027, 04:37 UTC');
		cleanup();
		await open('inflation', 390);
		expect(text()).toContain('13 Jan 2027');
		expect(text()).toContain('Updated 31 Dec 2026, 23:46 UTC');
		cleanup();
		await open('policy watch', 390);
		expect(text()).toContain('Next meeting 26 Jan 2027 – 27 Jan 2027');
		cleanup();
		await open('reporting center', 390);
		expect(text()).toContain('31 Dec 2026, 23:30 UTC');
		expect(text()).toContain('Next 1 Feb 2027, 08:00 UTC');
	});
});

describe('readable in both themes', () => {
	it.each(['light', 'dark'])('%s: chips and fields', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await open('inflation', 390);
		for (const chip of ['inflation', 'unemployment: limited data'])
			expect(contrast(byText('span', chip)), chip).toBeGreaterThanOrEqual(4.5);
		cleanup();
		for (const name of ['research', 'reporting center', 'holding']) {
			await open(name, 390);
			for (const field of all('input:not([type=checkbox]):not([type=hidden]), select, textarea'))
				expect(contrast(field), `${name} ${field.getAttribute('name')}`).toBeGreaterThanOrEqual(
					4.5
				);
			cleanup();
		}
	});

	it.each(['light', 'dark'])('%s: the date of an indicator', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await open('policy watch', 390);
		const dates = all('p').filter((p) => p.textContent?.trim() === '1 May 2026');
		expect(dates.length).toBeGreaterThan(0);
		for (const date of dates) expect(contrast(date), date.textContent).toBeGreaterThanOrEqual(4.5);
	});

	// Nothing but the edge tells that the one not chosen can be pressed.
	it.each(['light', 'dark'])('shows the edge of the filters of earnings, %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await open('earnings', 390);
		const other = one('nav.markets-earnings-scope a:not([aria-current])');
		const edge = getComputedStyle(other).borderTopColor;
		expect(contrast(other, edge)).toBeGreaterThanOrEqual(3);
	});

	it.each(['light', 'dark'])('is readable in the choice of a country, %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await open('inflation', 390);
		const names = all('[role=group][aria-label=Country] a > span');
		expect(names.length).toBeGreaterThan(1);
		for (const name of names) expect(contrast(name), name.textContent).toBeGreaterThanOrEqual(4.5);
	});
});

describe('controls side by side', () => {
	const height = (el: Element) => Math.round(rect(el).height);

	it('are one height', async () => {
		for (const width of [390, 1440]) {
			await open('research', width);
			const filter = one('input[name="symbol"]');
			expect(height(byText('button', 'Filter')), `filter ${width}`).toBe(height(filter));
			expect(height(byText('a', 'Clear')), `clear ${width}`).toBe(height(filter));
			cleanup();
			await open('memo', width);
			const save = byText('button', 'Save');
			expect(height(byText('button', 'Delete'))).toBe(height(save));
			expect(height(byText('a', 'All research'))).toBe(height(save));
			cleanup();
		}
	});
});
