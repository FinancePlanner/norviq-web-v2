import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet, tick } from 'svelte';
import '../../../../routes/layout.css';

vi.mock('$app/state', () => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn<() => void>() }));
const reportClientError = vi.hoisted(() => vi.fn<(error: unknown) => void>());
vi.mock('#lib/analytics/index.js', () => ({ reportClientError }));

import * as vigil from './index.js';
import * as intelligence from './intelligence.js';
import ModuleBesidePending from './__fixtures__/ModuleBesidePending.svelte';
import ModuleGridHarness from './__fixtures__/ModuleGridHarness.svelte';
import StreamedModule from '../../../../routes/__dev/kit/StreamedModule.svelte';

const snippet = (html: string) => createRawSnippet(() => ({ render: () => html }));
const metric = (label: string) => ({
	label,
	value: '1 234 567',
	delta: 0.02,
	basis: 'no trimestre'
});
const figures = (count: number) =>
	['Detentores', 'Ações detidas', 'Dez maiores', 'Novas posições', 'Saídas']
		.slice(0, count)
		.map(metric);

const modules = () => [...document.querySelectorAll<HTMLElement>('.nq-module')];
const module = () => modules()[0];
const metrics = () => [...document.querySelectorAll<HTMLElement>('.command-metric')];
const strip = () => document.querySelector('.vigil-metric-strip')!.getBoundingClientRect();
const width = (el: Element) => el.getBoundingClientRect().width;
const height = (el: Element) => el.getBoundingClientRect().height;

const { innerWidth, innerHeight } = window;
beforeEach(() => page.viewport(1280, 900));
afterEach(async () => {
	document.documentElement.style.fontSize = '';
	await page.viewport(innerWidth, innerHeight);
});

describe('Module on a phone', () => {
	beforeEach(() => page.viewport(390, 844));

	it('fits a long title, tabs, actions and four figures', async () => {
		await render(intelligence.Module, {
			title: 'Quem detém a Berkshire Hathaway, classe A',
			code: 'SECT',
			metrics: figures(4),
			expandHref: '/markets/x',
			actions: snippet('<button>Partilhar</button>'),
			tabs: snippet(
				'<nav class="segmented-control"><a class="segmented-link" href="/x">Aumentaram</a><a class="segmented-link" href="/y">Reduziram</a></nav>'
			)
		});
		expect(width(module())).toBeLessThanOrEqual(390);
		expect(module().scrollWidth).toBeLessThanOrEqual(module().clientWidth);
		expect(getComputedStyle(module()).padding).toBe('12px');
		const actions = [...module().querySelectorAll('a, button')];
		expect(actions).toHaveLength(4);
		for (const action of actions) expect(height(action)).toBeGreaterThanOrEqual(44);
	});

	it('cuts nothing when the text is twice as large', async () => {
		document.documentElement.style.fontSize = '200%';
		await render(intelligence.Module, {
			title: 'Quem detém a Berkshire Hathaway, classe A',
			code: 'SECT',
			metrics: figures(4),
			expandHref: '/markets/x',
			actions: snippet('<button>Partilhar</button>'),
			tabs: snippet(
				`<nav class="segmented-control">${['Aumentaram', 'Reduziram', 'Novas', 'Fechadas']
					.map((tab) => `<a class="segmented-link" href="/x">${tab}</a>`)
					.join('')}</nav>`
			)
		});
		expect(module().scrollWidth).toBeLessThanOrEqual(module().clientWidth);
		// The title gets a line of its own before its words are broken.
		expect(width(module().querySelector('h2')!)).toBeGreaterThan(300);
	});

	it.each<[string, intelligence.ModuleState]>([
		['empty', { kind: 'empty', message: 'None.', actionLabel: 'Find', actionHref: '/stocks' }],
		['filtered', { kind: 'filtered', onClear: () => {} }],
		['error', { kind: 'error', message: 'Could not load.' }],
		['pro', { kind: 'pro', benefit: 'See every fund.' }]
	])('%s: its action is easy to touch', async (_, state) => {
		await render(intelligence.Module, { title: 'Owners', state });
		const actions = [...module().querySelectorAll('a, button')];
		expect(actions).toHaveLength(1);
		expect(height(actions[0])).toBeGreaterThanOrEqual(44);
	});
});

describe('Module, with a very long word on a 320 px phone', () => {
	beforeEach(() => page.viewport(320, 700));
	const word = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft';

	it.each<[string, Partial<intelligence.ModuleProps>]>([
		['badge', { badge: { text: word, tone: 'info' } }],
		['empty', { state: { kind: 'empty', message: word, actionLabel: word, actionHref: '/x' } }],
		['error', { state: { kind: 'error', message: word } }],
		['pro', { state: { kind: 'pro', benefit: word } }]
	])('%s: keeps it inside the card', async (_, props) => {
		await render(intelligence.Module, { title: 'Owners', ...props });
		const card = module().getBoundingClientRect();
		const texts = [...module().querySelectorAll('p, a, .nq-regime-badge')].filter((el) =>
			el.textContent.includes(word)
		);
		expect(texts.length).toBeGreaterThan(0);
		for (const el of texts) {
			const { left, right } = el.getBoundingClientRect();
			expect(left).toBeGreaterThanOrEqual(card.left);
			expect(right).toBeLessThanOrEqual(card.right);
		}
		expect(module().scrollWidth).toBeLessThanOrEqual(module().clientWidth);
	});
});

describe('Module', () => {
	it('clears the filters and tries again', async () => {
		const onClear = vi.fn<() => void>();
		const onRetry = vi.fn<() => Promise<void>>().mockResolvedValue();
		await render(intelligence.Module, { title: 'A', state: { kind: 'filtered', onClear } });
		await userEvent.click(page.getByRole('button', { name: 'Clear filters' }));
		expect(onClear).toHaveBeenCalledOnce();
		await render(intelligence.Module, {
			title: 'B',
			state: { kind: 'error', message: 'No.', onRetry }
		});
		await userEvent.click(page.getByRole('button', { name: 'Try again' }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	it.each(['stock-detail-page', 'overview-modern-page'])(
		'keeps its own look inside .%s',
		async (name) => {
			const target = document.createElement('div');
			target.className = name;
			document.body.appendChild(target);
			try {
				await render(intelligence.Module, { target, props: { title: 'Owners' } });
				const style = getComputedStyle(module());
				expect(style.boxShadow).toBe('none');
				expect(style.borderRadius).toBe('16px');
				expect(style.borderWidth).toBe('1px');
				expect(style.padding).toBe('16px');
			} finally {
				target.remove();
			}
		}
	);

	const middle = (el: Element) => {
		const { left, right, top, bottom } = el.getBoundingClientRect();
		return { x: (left + right) / 2, y: (top + bottom) / 2 };
	};

	it.each<[string, intelligence.ModuleState]>([
		['empty', { kind: 'empty', message: 'None.', actionLabel: 'Find', actionHref: '/stocks' }],
		['filtered', { kind: 'filtered', onClear: () => {} }],
		['error', { kind: 'error', message: 'Could not load.' }],
		['pro', { kind: 'pro', benefit: 'See every fund.' }]
	])('%s: what it says is in the middle of the card', async (_, state) => {
		await render(intelligence.Module, { title: 'Owners', state, minHeight: '20rem' });
		const card = middle(module());
		const action = module().querySelector('a, button')!;
		const block = action.closest('.nq-module-state')!;
		expect(Math.abs(middle(action).x - card.x)).toBeLessThanOrEqual(1);
		expect(getComputedStyle(block.querySelector('p')!).textAlign).toBe('center');
		// Under the header, so a little below the middle of the card.
		const first = block.querySelector('svg, p')!.getBoundingClientRect().top;
		const last = action.getBoundingClientRect().bottom;
		expect(Math.abs((first + last) / 2 - middle(block).y)).toBeLessThanOrEqual(1);
		expect(middle(block).y).toBeGreaterThan(card.y);
	});

	it('has a line above the source, and none without a source', async () => {
		const line = () => {
			const source = module().querySelector('.vigil-source')?.parentElement;
			return source && getComputedStyle(source).borderTopWidth;
		};
		const { rerender } = await render(intelligence.Module, { title: 'Owners' });
		expect(line()).toBeUndefined();
		await rerender({
			meta: {
				source: 'Sample source',
				asOf: '2026-09-30',
				updatedAt: '2026-10-01T06:00:00Z',
				cadence: 'quarterly',
				stale: false
			}
		});
		expect(line()).toBe('1px');
	});

	it('fades in once, and not again when its state changes', async () => {
		const { rerender } = await render(intelligence.Module, {
			title: 'Owners',
			state: { kind: 'loading' }
		});
		const fade = () => module().getAnimations();
		expect(fade()).toHaveLength(1);
		const [first] = fade();
		await first.finished;
		await rerender({ title: 'Owners', state: { kind: 'ready' } });
		expect(fade()).toHaveLength(0);
		expect(getComputedStyle(module()).opacity).toBe('1');
	});

	it('does not fade for a reader who asked for less motion', async () => {
		const reduce = (value: string) =>
			cdp().send('Emulation.setEmulatedMedia', {
				features: [{ name: 'prefers-reduced-motion', value }]
			});
		await reduce('reduce');
		try {
			await render(intelligence.Module, { title: 'Owners' });
			expect(getComputedStyle(module()).animationName).toBe('none');
		} finally {
			await reduce('');
		}
	});
});

describe('Module, when its state changes', () => {
	const failed: intelligence.ModuleState = { kind: 'error', message: 'Could not load.' };
	const button = () => module().querySelector<HTMLButtonElement>('button')!;
	const heading = () => module().querySelector('h2');

	/** Renders a module, and keeps a list of what its status says from then on. */
	const show = async (state: intelligence.ModuleState) => {
		const { rerender } = await render(intelligence.Module, {
			title: 'Owners',
			expandHref: '/x',
			state
		});
		const status = module().querySelector('[role="status"]')!;
		expect(status.textContent.trim()).toBe('');
		const said: string[] = [];
		new MutationObserver(() => said.push(status.textContent.trim())).observe(status, {
			childList: true,
			characterData: true,
			subtree: true
		});
		return { said, to: (next: intelligence.ModuleState) => rerender({ state: next }) };
	};
	/** A retry whose end the test decides. */
	const pendingRetry = () => {
		const calls: PromiseWithResolvers<void>[] = [];
		const onRetry = vi.fn<() => Promise<void>>(() => {
			calls.push(Promise.withResolvers<void>());
			return calls.at(-1)!.promise;
		});
		return { calls, onRetry };
	};

	beforeEach(() => reportClientError.mockClear());

	it('moves the focus to the title when Try again goes away, and says how it ended', async () => {
		const { calls, onRetry } = pendingRetry();
		const { said, to } = await show({ ...failed, onRetry });
		await userEvent.click(button());
		expect(document.activeElement).toBe(button());
		await to({ kind: 'loading' });
		await expect.poll(() => document.activeElement).toBe(heading());
		await to({ kind: 'ready' });
		calls[0].resolve();
		await expect.poll(() => said).toEqual(['Loading…', 'Loaded']);
		expect(document.activeElement).toBe(heading());
	});

	it('moves the focus to the title when Clear filters goes away', async () => {
		let clear = () => {};
		const { said, to } = await show({ kind: 'filtered', onClear: () => clear() });
		clear = () => void to({ kind: 'ready' });
		await userEvent.click(button());
		await expect.poll(() => document.activeElement).toBe(heading());
		expect(said).toEqual(['Loaded']);
	});

	it('leaves the focus alone when it is elsewhere', async () => {
		const { said, to } = await show(failed);
		const link = module().querySelector('a')!;
		for (const element of [link, document.body]) {
			if (element === link) link.focus();
			else link.blur();
			for (const state of [{ kind: 'loading' }, { kind: 'ready' }, failed] as const) {
				// oxlint-disable-next-line no-await-in-loop -- one state after the other
				await to(state);
				expect(document.activeElement).toBe(element);
			}
		}
		expect(said.slice(0, 3)).toEqual(['Loading…', 'Loaded', 'Could not load.']);
	});

	it('moves the focus when the caller changes the state object in place', async () => {
		const state = $state<{ kind: string; message: string }>({ ...failed });
		await render(intelligence.Module, {
			title: 'Owners',
			state: state as intelligence.ModuleState
		});
		button().focus();
		state.kind = 'loading';
		await expect.poll(() => module().querySelector('button')).toBeNull();
		await expect.poll(() => document.activeElement).toBe(heading());
	});

	it('moves the focus while something else on the page is still loading', async () => {
		const sibling = Promise.withResolvers<string>();
		const load = (turn: number) => (turn ? sibling.promise : Promise.resolve('first'));
		const { rerender } = await render(ModuleBesidePending, { load, turn: 0, state: failed });
		await expect.poll(() => document.querySelector('[data-testid="beside"]')).not.toBeNull();
		button().focus();
		await rerender({ turn: 1 });
		await rerender({ state: { kind: 'loading' } });
		await rerender({ state: { kind: 'ready' } });
		sibling.resolve('second');
		await expect.poll(() => module().querySelector('button')).toBeNull();
		await expect.poll(() => document.activeElement).toBe(heading());
	});

	it.each(['tabs', 'actions', 'children'])(
		'moves the focus when a control in its %s goes away',
		async (part) => {
			const { rerender } = await render(intelligence.Module, {
				title: 'Owners',
				[part]: snippet('<button>Mine</button>')
			});
			button().focus();
			await rerender({ [part]: snippet('<p>Nothing to press</p>') });
			await expect.poll(() => module().querySelector('button')).toBeNull();
			await expect.poll(() => document.activeElement).toBe(heading());
		}
	);

	it('does not take the focus back after a click on empty space', async () => {
		const { to } = await show(failed);
		button().focus();
		await userEvent.click(document.body, { position: { x: 5, y: 800 } });
		expect(document.activeElement).toBe(document.body);
		await to({ kind: 'loading' });
		await expect.poll(() => module().querySelector('button')).toBeNull();
		expect(document.activeElement).toBe(document.body);
	});

	it('still moves the focus when the reader was in another window', async () => {
		const { to } = await show(failed);
		button().focus();
		// What the browser sends then: focusout, while the button keeps its place.
		button().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
		await tick();
		expect(document.activeElement).toBe(button());
		await to({ kind: 'loading' });
		await expect.poll(() => document.activeElement).toBe(heading());
	});

	describe('once a message was read out', () => {
		beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
		afterEach(() => void vi.useRealTimers());
		const spoken = () => module().querySelector('[role="status"]')!.textContent.trim();

		it('empties the status, so that nobody browsing meets the words twice', async () => {
			const { said, to } = await show(failed);
			await to({ kind: 'loading' });
			await vi.advanceTimersByTimeAsync(7000);
			await to({ kind: 'empty', message: 'No fund has it.' });
			// Each message gets the whole time, whatever came before it.
			await vi.advanceTimersByTimeAsync(7000);
			expect(spoken()).toBe('No fund has it.');
			await vi.advanceTimersByTimeAsync(2000);
			expect(spoken()).toBe('');
			expect(said).toEqual(['Loading…', 'No fund has it.', '']);
			expect(module().textContent).toContain('No fund has it.');
		});

		it('still says how a slow retry ended', async () => {
			const { calls, onRetry } = pendingRetry();
			const { said } = await show({ ...failed, onRetry });
			button().click();
			await expect.poll(spoken).toBe('Loading…');
			await vi.advanceTimersByTimeAsync(30_000);
			expect(spoken()).toBe('');
			calls[0].resolve();
			await expect.poll(spoken).toBe('Could not load.');
			expect(said).toEqual(['Loading…', '', 'Could not load.']);
		});

		it('leaves no timer behind when the module goes away', async () => {
			const { rerender, unmount } = await render(intelligence.Module, {
				title: 'Owners',
				state: failed
			});
			const started = vi.spyOn(globalThis, 'setTimeout');
			const cleared = vi.spyOn(globalThis, 'clearTimeout');
			try {
				await rerender({ state: { kind: 'loading' } });
				await expect.poll(spoken).toBe('Loading…');
				const own = started.mock.calls.findIndex(([, delay]) => delay === 8000);
				expect(own).not.toBe(-1);
				const timer = started.mock.results[own].value as number;
				expect(cleared).not.toHaveBeenCalledWith(timer);
				await unmount();
				expect(cleared).toHaveBeenCalledWith(timer);
			} finally {
				started.mockRestore();
				cleared.mockRestore();
			}
		});
	});

	it('says the same failure again, and keeps the focus on Try again', async () => {
		const { calls, onRetry } = pendingRetry();
		const { said } = await show({ ...failed, onRetry });
		button().focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => said).toEqual(['Loading…']);
		expect(document.activeElement).toBe(button());
		expect(button().getAttribute('aria-disabled')).toBe('true');
		calls[0].resolve();
		await expect.poll(() => said).toEqual(['Loading…', 'Could not load.']);
		expect(button().getAttribute('aria-disabled')).not.toBe('true');
		await userEvent.keyboard('{Enter}');
		calls[1].resolve();
		await expect.poll(() => said.slice(2)).toEqual(['Loading…', 'Could not load.']);
		expect(document.activeElement).toBe(button());
	});

	it('says a failure once when the module showed that it was loading', async () => {
		const { calls, onRetry } = pendingRetry();
		const state = { ...failed, onRetry };
		const { said, to } = await show(state);
		for (const round of [0, 1]) {
			/* oxlint-disable no-await-in-loop -- one round after the other */
			await userEvent.click(button());
			await to({ kind: 'loading' });
			await to({ ...state });
			calls[round].resolve();
			await expect.poll(() => button().getAttribute('aria-disabled')).not.toBe('true');
			/* oxlint-enable no-await-in-loop */
		}
		expect(said).toEqual(['Loading…', 'Could not load.', 'Loading…', 'Could not load.']);
	});

	it('stays usable, and reports it, when the retry itself is rejected', async () => {
		const { calls, onRetry } = pendingRetry();
		const { said } = await show({ ...failed, onRetry });
		await userEvent.click(button());
		const offline = new Error('offline');
		calls[0].reject(offline);
		await expect.poll(() => said).toEqual(['Loading…', 'Could not load.']);
		expect(reportClientError).toHaveBeenCalledExactlyOnceWith(offline);
		expect(module().textContent).toContain('Something went wrong');
		await userEvent.click(button());
		expect(onRetry).toHaveBeenCalledTimes(2);
	});

	it('stays usable when a caller returns nothing after all', async () => {
		const onRetry = vi.fn<() => void>() as unknown as () => Promise<void>;
		const { said } = await show({ ...failed, onRetry });
		await userEvent.click(button());
		await expect.poll(() => said).toEqual(['Loading…', 'Could not load.']);
		await userEvent.click(button());
		expect(onRetry).toHaveBeenCalledTimes(2);
		expect(reportClientError).not.toHaveBeenCalled();
	});

	it('starts one retry for a double press', async () => {
		const { calls, onRetry } = pendingRetry();
		const { said } = await show({ ...failed, onRetry });
		button().click();
		button().click();
		await expect.poll(() => said).toEqual(['Loading…']);
		button().click();
		expect(onRetry).toHaveBeenCalledOnce();
		calls[0].resolve();
		await expect.poll(() => said).toEqual(['Loading…', 'Could not load.']);
	});

	it('is silent when the first load works, and says so when it does not', async () => {
		const first = await show({ kind: 'loading' });
		await first.to({ kind: 'ready' });
		await expect.poll(() => module().querySelector('[aria-busy]')).toBeNull();
		expect(first.said).toEqual([]);
		await first.to({ kind: 'loading' });
		await first.to({ kind: 'empty', message: 'No fund has it.' });
		expect(first.said).toEqual(['Loading…', 'No fund has it.']);
	});

	it('says that the first load failed', async () => {
		const { said, to } = await show({ kind: 'loading' });
		await to(failed);
		await expect.poll(() => said).toEqual(['Could not load.']);
	});
});

// The example of the kit page: one Module that stays, and a promise that changes.
describe('Module, for streamed data', () => {
	type Rows = { name: string; change: number }[];
	const failure = 'This sample could not be loaded.';
	const link = () => module().querySelector<HTMLAnchorElement>('nav a')!;
	const heading = () => module().querySelector('h2');

	const show = async () => {
		const requests: PromiseWithResolvers<Rows>[] = [];
		const next = () => {
			requests.push(Promise.withResolvers<Rows>());
			return requests.at(-1)!.promise;
		};
		// Like invalidateAll: it is done as soon as the page has the new promise.
		let load = async () => {};
		const { rerender } = await render(StreamedModule, {
			rows: next(),
			onRetry: () => load(),
			tabs: snippet('<nav><a href="#reduced">Reduced</a></nav>')
		});
		load = () => rerender({ rows: next() });
		const card = module();
		await Promise.all(card.getAnimations().map((animation) => animation.finished));
		const said: string[] = [];
		const status = card.querySelector('[role="status"]')!;
		new MutationObserver(() => said.push(status.textContent.trim())).observe(status, {
			childList: true,
			subtree: true
		});
		/** The card is the one from the start, and it did not fade in again. */
		const same = () => module() === card && card.getAnimations().length === 0;
		return { requests, load: () => load(), said, same };
	};
	const retry = () => module().querySelector<HTMLButtonElement>('button')!;

	it('keeps the focus and says the outcome when Try again fails, and then works', async () => {
		const { requests, said, same } = await show();
		requests[0].reject(new Error('offline'));
		await expect.poll(() => said).toEqual([failure]);

		await userEvent.click(retry());
		await expect.poll(() => module().querySelector('[aria-busy]')).not.toBeNull();
		await expect.poll(() => document.activeElement).toBe(heading());
		requests[1].reject(new Error('offline'));
		await expect.poll(() => said).toEqual([failure, 'Loading…', failure]);
		expect(document.activeElement).toBe(heading());

		await userEvent.click(retry());
		await expect.poll(() => document.activeElement).toBe(heading());
		requests[2].resolve([{ name: 'Sample Fund A', change: 0.04 }]);
		await expect.poll(() => said.slice(3)).toEqual(['Loading…', 'Loaded']);
		expect(document.activeElement).toBe(heading());
		expect(module().textContent).toContain('Sample Fund A');
		expect(same()).toBe(true);
	});

	it('leaves the focus on a tab whose data loads again, and ignores an older answer', async () => {
		const { requests, load, said, same } = await show();
		requests[0].resolve([{ name: 'First', change: 0.01 }]);
		await expect.poll(() => module().textContent).toContain('First');
		link().focus();
		const tab = link();
		await load();
		await load();
		await expect.poll(() => said).toEqual(['Loading…']);
		requests[2].resolve([{ name: 'Third', change: 0.03 }]);
		await expect.poll(() => said).toEqual(['Loading…', 'Loaded']);
		requests[1].resolve([{ name: 'Second', change: 0.02 }]);
		await requests[1].promise;
		await tick();
		expect(module().textContent).toContain('Third');
		expect(module().textContent).not.toContain('Second');
		expect(document.activeElement).toBe(tab);
		expect(same()).toBe(true);
	});
});

describe('ErrorRetry', () => {
	it('can be used again after a rejected retry, and reports it', async () => {
		reportClientError.mockClear();
		const offline = new Error('offline');
		const onRetry = vi.fn<() => Promise<void>>().mockRejectedValue(offline);
		await render(vigil.ErrorRetry, { message: 'No.', onRetry });
		const retry = page.getByRole('button', { name: 'Try again' });
		await userEvent.click(retry);
		await expect.element(retry).toBeEnabled();
		await expect.poll(() => reportClientError.mock.calls).toEqual([[offline]]);
		await userEvent.click(retry);
		expect(onRetry).toHaveBeenCalledTimes(2);
	});
});

describe('ModuleGrid', () => {
	const spans: intelligence.ModuleProps[] = [
		{ title: 'Small', span: 'small' },
		{ title: 'Medium', span: 'medium', metrics: figures(4) },
		{ title: 'Large', span: 'large' }
	];
	const box = (el: Element) => {
		const { y, width: w, height: h } = el.getBoundingClientRect();
		return { y: Math.round(y), width: Math.round(w), height: Math.round(h) };
	};
	/** To the pixel: a height follows the font, and `box` rounds each value by itself. */
	const near = (actual: number, expected: number) =>
		expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
	const show = async (parent: number) => {
		await render(ModuleGridHarness, { width: parent, modules: spans });
		return modules().map(box);
	};

	it.each([600, 639])('%i px: one column', async (parent) => {
		const [small, medium, large] = await show(parent);
		expect([small.width, medium.width, large.width]).toEqual([parent, parent, parent]);
		near(medium.y, small.y + small.height + 16);
		near(large.y, medium.y + medium.height + 16);
	});

	it.each([640, 900, 1099])('%i px: two columns, large across both', async (parent) => {
		const [small, medium, large] = await show(parent);
		const column = (parent - 16) / 2;
		expect(Math.abs(small.width - column)).toBeLessThanOrEqual(1);
		expect(Math.abs(medium.width - column)).toBeLessThanOrEqual(1);
		expect(medium.y).toBe(small.y);
		expect(large.width).toBe(parent);
		expect(large.y).toBeGreaterThan(small.y);
	});

	it.each([1100, 1200])('%i px: twelve tracks, spans of 4, 6 and 12', async (parent) => {
		const [small, medium, large] = await show(parent);
		const track = (parent - 11 * 16) / 12;
		const span = (count: number) => count * track + (count - 1) * 16;
		expect(Math.abs(small.width - span(4))).toBeLessThanOrEqual(1);
		expect(Math.abs(medium.width - span(6))).toBeLessThanOrEqual(1);
		expect(medium.y).toBe(small.y);
		expect(large.width).toBe(parent);
	});

	it.each([
		[600, 600],
		[900, 442],
		[1200, 592]
	])('%i px: a child that is not a module gets a medium span', async (parent, expected) => {
		await render(ModuleGridHarness, { width: parent, modules: [], placeholder: true });
		const placeholder = document.querySelector('[data-testid="placeholder"]')!;
		expect(width(placeholder)).toBeCloseTo(expected, 0);
	});

	it('has fewer columns for a reader with larger text', async () => {
		document.documentElement.style.fontSize = '200%';
		const [small, medium] = await show(1200);
		expect([small.width, medium.width]).toEqual([1200, 1200]);
	});

	it('gives the modules of one row the same height', async () => {
		const [small, medium] = await show(900);
		expect(small.height).toBe(medium.height);
		expect(small.height).toBeGreaterThan(100);
	});

	it('is closer together on a phone', async () => {
		await page.viewport(390, 844);
		const [small, medium] = await show(390);
		near(medium.y, small.y + small.height + 12);
	});
});

describe('the figures of a module', () => {
	// The card is 34px wider than the strip: 16px of padding and a 1px border on each side.
	const show = async (stripWidth: number, count: number) => {
		await render(ModuleGridHarness, {
			width: stripWidth + 34,
			modules: [{ title: 'Owners', metrics: figures(count), span: 'large' }]
		});
		expect(strip().width).toBe(stripWidth);
		return metrics().map((el) => ({
			box: el.getBoundingClientRect(),
			style: getComputedStyle(el)
		}));
	};

	it.each([240, 400, 559])('%i px: hairlines meet between the rows', async (stripWidth) => {
		const [first, second, third, fourth] = await show(stripWidth, 4);
		expect(second.box.top).toBe(first.box.top);
		expect(second.style.borderLeftWidth).toBe('1px');
		expect(second.box.left).toBeCloseTo(first.box.right, 1);
		// The vertical line of a row ends where the row line starts.
		expect(second.box.bottom).toBeCloseTo(fourth.box.top, 0);
		expect(first.box.bottom).toBeCloseTo(third.box.top, 0);
		expect(third.style.borderTopWidth).toBe('1px');
		expect(fourth.style.borderTopWidth).toBe('1px');
		expect(fourth.box.right - third.box.left).toBeCloseTo(strip().width, 1);
		// 12px on both sides of the row line, and nothing under the last row.
		expect(first.style.paddingBottom).toBe('12px');
		expect(second.style.paddingBottom).toBe('12px');
		expect(third.style.paddingTop).toBe('12px');
		expect(fourth.box.bottom).toBeCloseTo(strip().bottom, 0);
		expect(fourth.style.paddingBottom).toBe('0px');
	});

	it.each([3, 5])('draws the last row line across the strip for %i figures', async (count) => {
		const all = await show(400, count);
		const last = all.at(-1)!;
		expect(last.box.width).toBeCloseTo(strip().width, 1);
		expect(last.style.borderTopWidth).toBe('1px');
		expect(all.at(-2)!.box.bottom).toBeCloseTo(last.box.top, 0);
		expect(all.at(-2)!.style.paddingBottom).toBe('12px');
	});

	it('uses the full width in four columns', async () => {
		const all = await show(560, 4);
		expect(new Set(all.map(({ box }) => box.top)).size).toBe(1);
		expect(all[0].style.paddingLeft).toBe('0px');
		expect(all[3].style.paddingRight).toBe('0px');
		expect(all[2].style.paddingRight).toBe('12px');
		expect(all.map(({ style }) => style.paddingBottom)).toEqual(['0px', '0px', '0px', '0px']);
	});

	it('sets the value and its change apart from the label', async () => {
		await show(560, 4);
		const weight = (part: string) => getComputedStyle(metrics()[0].querySelector(part)!).fontWeight;
		expect(weight('.command-metric-label')).toBe('400');
		expect(weight('.command-metric-value')).toBe('600');
		expect(weight('.vigil-delta')).toBe('600');
	});

	it('stacks them in one column under 240px', async () => {
		const all = await show(239, 3);
		expect(new Set(all.map(({ box }) => box.left)).size).toBe(1);
		expect(all[1].style.borderTopWidth).toBe('1px');
		expect(all[1].box.top - all[0].box.bottom).toBeCloseTo(12, 0);
	});

	it('leaves the strip of a page as it was', async () => {
		await render(vigil.MetricStrip, {
			children: snippet('<div class="command-metric"><span>1</span></div>')
		});
		const style = getComputedStyle(document.querySelector('.vigil-metric-strip')!);
		expect(style.gap).toBe('16px');
		expect(style.marginBottom).not.toBe('0px');
		expect(getComputedStyle(metrics()[0]).padding).toBe('0px');
	});
});
