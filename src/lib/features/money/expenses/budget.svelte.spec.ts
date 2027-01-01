import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';

// The Budget page in a real browser: its widths, its table, its menu and the keyboard.

const app = vi.hoisted(() => ({ locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		},
		url: new URL('http://x/expenses')
	}
}));
const nav = vi.hoisted(() => ({
	goto: vi.fn<(href: string, options?: object) => Promise<void>>(() => Promise.resolve()),
	invalidateAll: () => Promise.resolve(),
	refreshAll: () => Promise.resolve(),
	afterNavigate: () => {},
	beforeNavigate: () => {},
	preloadData: vi.fn<(href: string) => Promise<unknown>>(() => new Promise(() => {}))
}));
vi.mock('$app/navigation', () => nav);
/** What a form is answered with. Without one a form is left alone, and nothing is ever sent. */
type Answer = { type: string; status?: number; data?: unknown; location?: string };
const forms = vi.hoisted(() => ({
	answer: null as null | Answer,
	sent: [] as [string, Record<string, unknown>][],
	/** What the page does with the answer: SvelteKit's own update(). */
	update: () => {}
}));
vi.mock('$app/forms', () => ({
	// As SvelteKit's enhance: the callback before the request, and what it returns after the answer.
	enhance: (form: HTMLFormElement, submit?: (input: object) => unknown) => {
		const send = async (event: SubmitEvent) => {
			const result = forms.answer;
			if (!result) return;
			event.preventDefault();
			const formData = new FormData(form);
			const input = { formElement: form, formData, action: new URL(form.action), cancel() {} };
			const after = (await submit?.(input)) as undefined | ((answer: object) => unknown);
			forms.sent.push([form.getAttribute('action')!, Object.fromEntries(formData)]);
			const update = () => Promise.resolve(forms.update());
			await (after ? after({ ...input, result, update }) : update());
		};
		const listener = (event: SubmitEvent) => void send(event);
		form.addEventListener('submit', listener);
		return { destroy: () => form.removeEventListener('submit', listener) };
	}
}));

// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import BudgetPage from '../../../../routes/(app)/expenses/+page.svelte';
import { categoriesByPillar, type CategoryRowVM, type PillarCardVM } from './vm.js';

const pillar = (key: string, label: string, over: Partial<PillarCardVM> = {}): PillarCardVM => ({
	key,
	label,
	hint: 'Rent, groceries, utilities',
	colorVar: '--color-pillar-fundamentals',
	isCustom: false,
	targetCents: 155000,
	target: '€1,550.00',
	planned: '€1,480.00',
	spent: '€1,312.40',
	left: '€237.60',
	overspent: false,
	spentShare: 85,
	hasTarget: true,
	detailURL: '/expenses/' + key,
	...over
});
const category = (name: string, pillarLabel: string, over: Partial<CategoryRowVM> = {}) => ({
	id: 'c-' + name,
	name,
	pillarLabel,
	colorVar: pillarLabel === 'All pillars' ? '' : '--color-pillar-fun',
	isDefault: true,
	canDelete: false,
	...over
});
const LONG = 'Casa de férias da família em Tavira';
const item = (id: string, title: string, label: string) => ({
	id,
	title,
	amount: '−€84.20',
	day: '2027-01-07',
	date: 'Jan 7',
	pillar: label
});

const vm = {
	monthLabel: 'January 2027',
	monthQuery: '2027-01',
	prevMonthURL: '/expenses?month=2026-12',
	nextMonthURL: '/expenses?month=2027-02',
	hasLoadError: false,
	errorMessage: '',
	budgetFailed: false,
	spending: 'known',
	reportsBack: '',
	hasSnapshot: true,
	snapshotID: 'snap',
	revision: 1,
	activityFailed: false,
	planItemsFailed: false,
	salary: '€3,100.00',
	spentTotal: '€3,350.50',
	plannedTotal: '€2,800.00',
	hasPlan: true,
	ownShare: true,
	overPlan: '€550.50',
	spentPct: 120,
	goalsTotal: '€3,100.00',
	leftOfGoals: '€250.50',
	overGoals: true,
	pillars: [
		pillar('fundamentals', 'Fundamentals'),
		pillar('fun', 'Fun', { spentShare: 164, overspent: true, left: '€398.10' }),
		pillar('tavira', LONG, { isCustom: true }),
		pillar('gifts', 'Gifts', { target: '', left: '', spentShare: null, hasTarget: false })
	],
	activity: [
		item('e1', 'Groceries', 'Fundamentals'),
		item('e2', 'A very long name of a shop that sells everything', LONG),
		item('e3', 'Cinema', 'Fun')
	],
	activityCut: false,
	planItems: [{ id: 'p1', title: 'Rent', pillar: 'Fundamentals', planned: '€1,100.00' }],
	suggestions: [{ id: 's1', title: 'Less', message: 'Message', savings: '€1.00', savingsValue: 1 }],
	suggestionsError: '',
	categories: [
		category('Other', 'All pillars'),
		category('Cinema', 'Fun'),
		category('Dog', 'Fun', { isDefault: false, canDelete: true }),
		category('Rent', 'Fundamentals')
	],
	recurring: [
		{ id: 'r1', title: 'Gym', amount: '€1,100.00', pillar: 'Fundamentals', frequency: 'Monthly' }
	],
	isPro: true,
	hasPartner: true,
	partnerName: 'Partner name',
	financialGoals: [],
	portfolioLists: [],
	templates: [],
	reallocations: [],
	alertPolicy: {
		categoryThreshold: '10',
		totalThreshold: '5',
		alertsEnabled: true,
		alertOnUnbudgeted: false
	},
	discipline: null,
	capacity: {
		symbol: 'VWCE',
		month: '',
		surplus: '€69.50',
		hasSurplus: true,
		source: 'investment',
		units: '0.58',
		price: '€120.20',
		quoteStale: false,
		disclaimer: '',
		overspend: []
	},
	drift: {
		snapshotID: 'snap',
		revision: 1,
		currencyCode: 'EUR',
		level: 'red',
		levelLabel: 'Over threshold',
		totalTarget: '€2,180.00',
		totalActual: '€2,730.50',
		driftAmount: '€550.50',
		driftPercent: '+25.2%',
		investmentTarget: '€620.00',
		lostCapital: '€550.50',
		surplusReady: '€0.00',
		hasTargets: true,
		hasSuggestions: false,
		categories: [
			{
				id: 'i1',
				title: 'Trip',
				level: 'red',
				levelLabel: 'Over threshold',
				inPlan: true,
				actual: '€1,018.10',
				target: '€700.00',
				drift: '€318.10',
				driftPercent: '+45.4%',
				eligible: false,
				suggestedCut: 0,
				suggestedCutLabel: ''
			}
		]
	}
};

const pro = { household_partner: true, recurring_templates: true, receipt_scan: true };
const dataOf = (over: object = {}, features: object = pro) => ({
	vm: { ...vm, ...over },
	features,
	taxTeaser: Promise.resolve({ loadError: '', hasData: false })
});
const open = (over: object = {}, features: object = pro) =>
	render(BudgetPage as never, { props: { data: dataOf(over, features), form: null } } as never);

const at = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const named = (role: string, name: string) => page.getByRole(role, { name, exact: true });
const box = (el: Element) => el.getBoundingClientRect();
const section = (title: string) =>
	[...document.querySelectorAll('section')].find(
		(s) => s.querySelector('h2')?.textContent?.trim() === title
	)!;

beforeEach(async () => {
	app.locale = 'en';
	nav.preloadData.mockClear();
	nav.goto.mockClear();
	forms.answer = null;
	forms.sent = [];
	await page.viewport(1440, 900);
});
afterEach(async () => {
	document.body.style.paddingInline = '';
	await page.viewport(414, 896);
});

describe('categoriesByPillar', () => {
	it('has a line per pillar in their order, then the own pillars, then those of all', () => {
		const rows = [
			...vm.categories,
			category('Keys', LONG, { colorVar: '--color-pillar-custom-1' })
		] as CategoryRowVM[];
		expect(
			categoriesByPillar(rows).map((line) => [line.pillar, line.rows.map((row) => row.name)])
		).toEqual([
			['Fundamentals', ['Rent']],
			['Fun', ['Cinema', 'Dog']],
			[LONG, ['Keys']],
			['All pillars', ['Other']]
		]);
		expect(categoriesByPillar([])).toEqual([]);
	});
});

describe('the pillars', () => {
	it('are a table with headers, and a bar that says its share', () => {
		open();
		const table = section('Pillars').querySelector('table')!;
		expect([...table.querySelectorAll('thead th')].map((th) => th.textContent?.trim())).toEqual([
			'Pillar',
			'Goal',
			'Planned',
			'Spent',
			'Left',
			'Share of goal spent'
		]);
		const bars = [...table.querySelectorAll('[role="img"]')];
		expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual([
			'85% of goal spent',
			'164% of goal spent',
			'85% of goal spent'
		]);
		// Over the goal: a full bar, not one that leaves its track, and the word.
		expect(box(bars[1].firstElementChild!).width).toBeCloseTo(box(bars[1]).width, 0);
		const rows = [...table.querySelectorAll('tbody tr')];
		expect(rows[1].textContent).toContain('€398.10 over');
		// No goal: dashes, no bar.
		expect(rows[3].querySelector('[role="img"]')).toBeNull();
		expect(rows[3].textContent?.match(/—/g)).toHaveLength(2);
	});

	it('open their page from anywhere in the row', () => {
		open();
		const row = section('Pillars').querySelector('tbody tr')!;
		const { right, top, height } = box(row);
		const hit = document.elementFromPoint(right - 8, top + height / 2);
		expect(hit?.closest('a')?.getAttribute('href')).toBe('/expenses/fundamentals');
	});
});

describe('the page at each width', () => {
	it.each([
		[320, 'pt-PT'],
		[320, 'en'],
		[390, 'pt-PT'],
		[768, 'en'],
		[1024, 'pt-PT'],
		[1440, 'en']
	] as const)('does not scroll sideways at %i in %s', async (width, locale) => {
		app.locale = locale;
		await page.viewport(width, 800);
		// The room the app's frame leaves the page.
		document.body.style.paddingInline = '16px';
		open();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
		// No text lies over an amount or outside its row.
		for (const row of document.querySelectorAll('.app-page-content :is(li, li div)')) {
			expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
		}
	});

	it.each([320, 390])('has room for a refused fund at %i in Portuguese', async (width) => {
		app.locale = 'pt-PT';
		await page.viewport(width, 800);
		document.body.style.paddingInline = '16px';
		// Without scripts the refusal comes with the page: the form is open then.
		const form = { fundError: 'Choose a ticker like VWCE or IWDA.' };
		render(BudgetPage as never, { props: { data: dataOf(), form } } as never);
		const fund = at('#expenses-dca-form');
		const [field, button, reason] = ['input[name="symbol"]', 'button', '[role="alert"]'].map(
			(part) => box(fund.querySelector(part)!)
		);
		expect(fund.textContent).toContain('Escolha um ticker como VWCE ou IWDA.');
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
		expect(field.width).toBeGreaterThan(80);
		expect(field.right).toBeLessThanOrEqual(button.left);
		expect(button.right).toBeLessThanOrEqual(width - 16);
		// The reason is under both, not beside them.
		expect(reason.top).toBeGreaterThanOrEqual(Math.max(field.bottom, button.bottom));
	});

	it('keeps the title of a section clear of its action at 320, with the Pro mark too', async () => {
		app.locale = 'pt-PT';
		await page.viewport(320, 800);
		document.body.style.paddingInline = '16px';
		open({ isPro: false });
		const actions = [...document.querySelectorAll('.head-action')];
		expect(actions.length).toBeGreaterThan(5);
		for (const action of actions) {
			const title = action.closest('section')!.querySelector('h2')!;
			const words = document.createRange();
			words.selectNodeContents(title);
			expect(words.getBoundingClientRect().right).toBeLessThanOrEqual(box(action).left);
		}
	});

	it('has activity and plan side by side from 1024px, one under the other below', async () => {
		open();
		const places = () => [box(section('Recent activity')), box(section('Plan items'))];
		let [activity, plan] = places();
		expect(plan.top).toBe(activity.top);
		expect(plan.left).toBeGreaterThan(activity.right);
		await page.viewport(1023, 900);
		[activity, plan] = places();
		expect(plan.top).toBeGreaterThanOrEqual(activity.bottom);
	});

	it('lists the pillars without a table on a phone', async () => {
		await page.viewport(390, 844);
		open();
		expect(box(section('Pillars').querySelector('table')!).height).toBe(0);
		expect(section('Pillars').querySelector('ul')!.innerText).toContain('€398.10 over');
	});
});

describe('the head', () => {
	it('has one filled button, and the other actions in a menu', async () => {
		open();
		expect(document.querySelectorAll('.app-page-content [data-nq-btn="primary"]')).toHaveLength(1);
		await named('button', 'More actions').click();
		const menu = document.querySelector<HTMLDialogElement>('.budget-actions dialog')!;
		expect(menu.open).toBe(true);
		expect(
			[...menu.querySelectorAll<HTMLElement>('.holdings-menu-item')].map((el) => [
				el.textContent?.trim(),
				el.getAttribute('href')
			])
		).toEqual([
			['Import spreadsheet', '/expenses/import'],
			['Scan receipts', null],
			['Plan a purchase', '/expenses/financing'],
			['Household partner', null]
		]);
		await userEvent.keyboard('{Escape}');
		expect(menu.open).toBe(false);
		await expect.element(named('button', 'More actions')).toHaveFocus();
	});

	it('opens the form of an action of the menu', async () => {
		open();
		await named('button', 'More actions').click();
		await named('button', 'Household partner').click();
		expect(at('.budget-actions dialog').hasAttribute('open')).toBe(false);
		expect(nav.preloadData).toHaveBeenCalledWith('/expenses/partner');
	});

	it('offers a free account Pro in place of the form', async () => {
		open({ isPro: false }, {});
		await named('button', 'More actions').click();
		await page.getByRole('button', { name: 'Household partner Pro' }).click();
		await expect
			.poll(() => at('#expense-action-dialog')?.textContent)
			.toContain('Household partner');
		expect(nav.preloadData).not.toHaveBeenCalled();
	});

	it('names the salary in the one control that the guided start marks for it', () => {
		open();
		const marked = [...document.querySelectorAll('[data-guide="budget-salary"]')];
		// The currency question sends people to an action of this name.
		expect(marked.map((el) => el.textContent?.trim())).toEqual(['Edit salary and pillar targets']);
	});
});

describe('the action of a section', () => {
	const styled = (rule: string) => {
		const probe = document.createElement('span');
		probe.style.cssText = rule;
		document.body.appendChild(probe);
		const { color, fontWeight } = getComputedStyle(probe);
		probe.remove();
		return { color, fontWeight };
	};

	// The head of a panel has a colour and a weight of its own for what is in it.
	it.each([
		'font-weight: 600; color: var(--color-tint);',
		'font-weight: 400; color: var(--muted-foreground);'
	])('is ink, and gold when it is a link, whatever the head says: %s', (rule) => {
		const style = document.createElement('style');
		style.textContent = `.nq-panel-trailing { ${rule} }`;
		document.head.appendChild(style);
		try {
			open();
			const look = (selector: string) =>
				[...document.querySelectorAll(selector)].map((action) => {
					const { color, fontWeight } = getComputedStyle(action);
					return { color, fontWeight };
				});
			const buttons = look('button.head-action');
			expect(buttons.length).toBeGreaterThan(5);
			for (const button of buttons)
				expect(button).toEqual(styled('font-weight: 600; color: var(--foreground)'));
			const links = look('a.head-action');
			expect(links.length).toBeGreaterThan(0);
			for (const link of links)
				expect(link).toEqual(styled('font-weight: 600; color: var(--color-tint)'));
		} finally {
			style.remove();
		}
	});
});

describe('the actions of a row', () => {
	it.each([
		['Recent activity', 'Edit Groceries', /^\/expenses\/e1\/edit\?on=2027-01-07&month=2027-01&t=/],
		['Plan items', 'Edit Rent', /^\/expenses\/plan-item\/p1\?month=2027-01$/],
		['Recurring', 'Log Gym', /^\/expenses\/record\?month=2027-01&recurring=r1$/],
		['Recurring', 'Edit Gym', /^\/expenses\/recurring\/r1\?month=2027-01$/]
	])('in %s, "%s" opens its form by keyboard', async (title, name, href) => {
		open();
		const button = section(title).querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!;
		button.focus();
		expect(document.activeElement).toBe(button);
		await userEvent.keyboard('{Enter}');
		expect(nav.preloadData).toHaveBeenCalledWith(expect.stringMatching(href));
	});

	it('searches the listed expenses, and filters by every pillar of the month', async () => {
		open();
		const list = section('Recent activity');
		const titles = () =>
			[...list.querySelectorAll('li p:first-child')]
				.map((p) => p.textContent)
				.filter((_, i) => i % 2 === 0);
		await named('searchbox', 'Search spending log').fill('cine');
		expect(titles()).toEqual(['Cinema']);
		await named('searchbox', 'Search spending log').fill('nothing like it');
		expect(list.textContent).toContain('No expense here matches.');
		await named('searchbox', 'Search spending log').fill('');
		await named('combobox', 'Filter spending pillar').selectOptions(LONG);
		expect(titles()).toEqual(['A very long name of a shop that sells everything']);
	});

	it('filters by all pillars again in a month that lacks the chosen one', async () => {
		const screen = open();
		const filter = named('combobox', 'Filter spending pillar');
		await filter.selectOptions(LONG);
		const other = {
			pillars: vm.pillars.filter((p) => p.label !== LONG),
			activity: vm.activity.filter((e) => e.pillar !== LONG)
		};
		await screen.rerender({ data: dataOf(other) } as never);
		await expect.element(filter).toHaveDisplayValue('All pillars');
		expect(section('Recent activity').querySelectorAll('li')).toHaveLength(2);
		// A pillar that the next month has stays chosen.
		await filter.selectOptions('Fun');
		await screen.rerender({ data: dataOf() } as never);
		await expect.element(filter).toHaveDisplayValue('Fun');
	});

	it('says that the search looks at the latest ones only', () => {
		open({ activityCut: true });
		expect(at('input[type="search"]').getAttribute('placeholder')).toBe('Search the latest 3');
	});
});

describe('the categories', () => {
	it('delete an own one after asking, and no other', async () => {
		const sent = vi.fn<(id: FormDataEntryValue | null) => void>();
		const submitted = (event: Event) => {
			if (!event.defaultPrevented) sent(new FormData(event.target as HTMLFormElement).get('id'));
			event.preventDefault();
		};
		document.addEventListener('submit', submitted);
		const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
		open();
		expect(document.querySelectorAll('form[action="?/deleteCategory"]')).toHaveLength(1);
		await named('button', 'Delete Dog').click();
		expect(ask).toHaveBeenCalledWith('Delete this category?');
		expect(sent).not.toHaveBeenCalled();
		ask.mockReturnValue(true);
		await named('button', 'Delete Dog').click();
		expect(sent).toHaveBeenCalledWith('c-Dog');
		document.removeEventListener('submit', submitted);
		ask.mockRestore();
	});
});

describe('every section', () => {
	/** The sections from the top, each with its links and buttons, those of its rows apart. */
	const sections = () =>
		[...document.querySelectorAll('.app-page-content section')].map((s) => [
			s.querySelector('h2')?.textContent?.trim(),
			[...s.querySelectorAll('a, button')]
				.filter((el) => !el.closest('li, tbody, dd'))
				.map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim())
		]);
	const head = () =>
		[...document.querySelectorAll('.budget-header a, .budget-header button')]
			.filter((el) => !el.closest('dialog'))
			.map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim());

	const top = [
		['Spent this month', []],
		['Pillars', ['Edit salary and pillar targets']]
	];
	const lower = [
		['Tax estimate', ['Set up tax profile']],
		['Categories', ['Add category']],
		['Recurring', ['Add recurring']],
		['Alerts', ['Edit Alerts']]
	];
	const settings = ['Budget settings', ['Save alert policy', 'Save current targets']];
	const full = [
		...top,
		['Recent activity', ['All activity']],
		['Plan items', ['Add item', 'Bulk edit']],
		['Invest what is left', ['Change fund', 'Set ticker']],
		...lower,
		['Monthly surplus', []],
		['Suggestions', []],
		settings
	];

	it('of a full month is there with its action', async () => {
		open({ hasPartner: false, partnerName: '' });
		await expect.poll(sections).toEqual(full);
		expect(head()).toEqual(['Previous month', 'Next month', 'More actions', 'Record spend']);
	});

	it('of a month with a partner is there, and the partner', async () => {
		open();
		await expect
			.poll(sections)
			.toEqual([...full, ['Household partner', ['Edit Household partner']]]);
	});

	it('of an empty month is there with what starts it', async () => {
		open({
			hasPartner: false,
			activity: [],
			planItems: [],
			categories: [],
			recurring: [],
			suggestions: [],
			capacity: null,
			hasSnapshot: false,
			alertPolicy: null,
			drift: null
		});
		await expect
			.poll(sections)
			.toEqual([
				...top,
				['Recent activity', []],
				['Plan items', ['Add item']],
				['Invest what is left', ['Set up budget']],
				...lower.filter(([title]) => title !== 'Alerts'),
				['Suggestions', []]
			]);
	});

	it('of a budget without targets is there with what starts it', async () => {
		open({ hasPartner: false, drift: { ...vm.drift, hasTargets: false, categories: [] } });
		await expect
			.poll(sections)
			.toEqual(full.map((s) => (s[0] === 'Monthly surplus' ? [s[0], ['Add a target']] : s)));
	});
});

describe('the answer to a form', () => {
	const change = named('button', 'Change fund');
	const refusal = {
		type: 'failure',
		status: 400,
		data: { fundError: 'Choose a ticker like VWCE or IWDA.' }
	};

	it('closes the fund form when the fund is set, and goes back to its button', async () => {
		const screen = open();
		forms.answer = { type: 'success', status: 200, data: { ok: true } };
		forms.update = () =>
			void screen.rerender({
				data: dataOf({ capacity: { ...vm.capacity, symbol: 'IWDA' } }),
				form: { ok: true }
			} as never);
		await change.click();
		await named('textbox', 'DCA ticker').fill('IWDA');
		await named('button', 'Set ticker').click();
		await expect.element(change).toHaveFocus();
		await expect.element(change).toHaveAttribute('aria-expanded', 'false');
		expect(box(at('#expenses-dca-form')).height).toBe(0);
		expect(forms.sent).toEqual([['?/dcaTicker', { month: '2027-01', symbol: 'IWDA' }]]);
		expect(section('Invest what is left').textContent).toContain('would go to IWDA');
	});

	it('leaves the fund form open with the reason when the fund is refused', async () => {
		const screen = open();
		forms.answer = refusal;
		forms.update = () => void screen.rerender({ form: refusal.data } as never);
		await change.click();
		await named('textbox', 'DCA ticker').fill('NOPE');
		await named('button', 'Set ticker').click();
		const field = named('textbox', 'DCA ticker');
		await expect.element(field).toHaveAccessibleDescription('Choose a ticker like VWCE or IWDA.');
		await expect.element(field).toHaveValue('NOPE');
		await expect.element(change).toHaveAttribute('aria-expanded', 'true');
		// Said beside the field, and not at the top of the page as well.
		expect(document.querySelectorAll('.app-page-content [role="alert"]')).toHaveLength(1);
	});

	const categoryForm = { monthQuery: '2027-01', name: '', pillar: '', error: '' };
	const dialog = () => at('#expense-action-panel').closest('dialog')!;
	const openCategory = async () => {
		nav.preloadData.mockResolvedValueOnce({
			type: 'loaded',
			status: 200,
			data: { vm: categoryForm }
		});
		open();
		await named('button', 'Add category').click();
		await named('textbox', 'Name').fill('Dog');
	};

	it('closes the dialog and reads the page again when a category is saved', async () => {
		await openCategory();
		forms.answer = { type: 'redirect', status: 303, location: '/expenses?month=2027-01' };
		await named('button', 'Save category').click();
		await expect
			.poll(() => nav.goto.mock.calls)
			.toEqual([['/expenses?month=2027-01', { refreshAll: true }]]);
		expect(forms.sent).toEqual([
			['/expenses/category', { month: '2027-01', name: 'Dog', pillar: '' }]
		]);
		await expect.poll(() => dialog().open).toBe(false);
	});

	it('keeps the dialog and what was typed, with the reason, when it is refused', async () => {
		await openCategory();
		forms.answer = {
			type: 'failure',
			status: 400,
			data: { vm: { ...categoryForm, name: 'Dog', error: 'Could not save category.' } }
		};
		await named('button', 'Save category').click();
		await expect.element(page.getByText('Could not save category.')).toBeVisible();
		await expect.element(named('textbox', 'Name')).toHaveValue('Dog');
		expect(dialog().open).toBe(true);
		expect(nav.goto).not.toHaveBeenCalled();
	});
});

describe('the sections with a form', () => {
	it('opens the field for another fund from the head', async () => {
		open();
		const form = at('#expenses-dca-form');
		const change = named('button', 'Change fund');
		expect(box(form).height).toBe(0);
		await expect.element(change).toHaveAttribute('aria-expanded', 'false');
		await change.click();
		await expect.element(change).toHaveAttribute('aria-expanded', 'true');
		expect(box(form).height).toBeGreaterThan(0);
		expect(form.querySelector<HTMLInputElement>('[name="symbol"]')?.value).toBe('VWCE');
	});

	it('opens the alert limits further down from "Edit" beside Alerts', async () => {
		open();
		const limits = document.querySelector<HTMLDetailsElement>('#budget-alerts')!;
		expect(limits.open).toBe(false);
		await named('button', 'Edit Alerts').click();
		await expect.poll(() => limits.open).toBe(true);
		expect(document.activeElement).toBe(limits.querySelector('summary'));
		// Closed by hand, it opens again.
		limits.querySelector('summary')?.click();
		await expect.poll(() => limits.open).toBe(false);
		await named('button', 'Edit Alerts').click();
		await expect.poll(() => limits.open).toBe(true);
	});

	it('has no Alerts without limits to edit', () => {
		open({ alertPolicy: null });
		expect(section('Alerts')).toBeUndefined();
	});
});
