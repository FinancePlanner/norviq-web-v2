import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import QueryHarness from '#lib/features/dashboard/today/__fixtures__/QueryHarness.svelte';
import { emptyAnalysisTab } from '../analysis/types.js';
import type {
	DetailViewModel,
	ForecastTabVM,
	OwnershipTabVM,
	StatementsTabVM,
	Trouble
} from '../detail.js';
import DetailPage from '../DetailPage.svelte';
import { detail, pro, TODAY } from '../overview/__fixtures__/detail.js';

const nav = vi.hoisted(() => ({
	goto: vi.fn<() => Promise<void>>(),
	invalidateAll: vi.fn<() => Promise<void>>()
}));
vi.mock('$app/navigation', () => ({ ...nav, beforeNavigate: () => {} }));
vi.mock('$app/forms', () => ({ enhance: () => {} }));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en' }, url: new URL('http://x/portfolio/acme') }
}));

const FAILED = 'This part did not load.';
const LOADED = 'This part has loaded.';

const again = page.getByRole('button', { name: 'Try again' });

const forecast = (trouble: Trouble): ForecastTabVM => ({
	hasData: !trouble,
	trouble,
	scenarios: trouble ? [] : [{ kind: 'Base', years: [] }],
	chart: null,
	currency: null
});
const statements = (cashFlow: Trouble, all: Trouble = ''): StatementsTabVM => ({
	hasData: !all,
	trouble: all,
	troubles: { balanceSheet: all, cashFlow, ratios: all },
	balanceSheet: [{ label: 'Total assets', value: '5' }],
	cashFlow: cashFlow ? [] : [{ label: 'Free cash flow', value: '5' }],
	ratioRows: [{ label: 'Current ratio', value: '5' }],
	balancePeriod: '',
	cashFlowPeriod: '',
	ratiosPeriod: ''
});

function open(over: Partial<DetailViewModel>, late: ForecastTabVM | null = null) {
	const props = (vm: Partial<DetailViewModel>, part: unknown) => ({
		vm: detail({ ...pro, ...vm }),
		isPro: true,
		series: null,
		forecast: part,
		sentiment: null,
		today: TODAY,
		shareURL: ''
	});
	const screen = render(QueryHarness, { props: { Page: DetailPage, props: props(over, late) } });
	/** What a screen reader is told, each time anew. */
	const told: string[] = [];
	const region = screen.container.querySelector('p.sr-only[role="status"]');
	new MutationObserver(() => {
		const text = region!.textContent.trim();
		if (text) told.push(text);
	}).observe(region ?? document.createElement('p'), {
		childList: true,
		characterData: true,
		subtree: true
	});
	return {
		told,
		/** The page with another answer of its load. */
		show: (vm: Partial<DetailViewModel>, part: unknown = null) =>
			screen.rerender({ props: { props: props({ ...over, ...vm }, part) } })
	};
}

/** What the next load of the page does, when the test lets it. */
function loading(show: () => Promise<unknown>) {
	let go!: () => void;
	const wait = new Promise<void>((resolve) => {
		go = resolve;
	});
	nav.invalidateAll.mockImplementationOnce(async () => {
		await wait;
		await show();
	});
	return () => go();
}
const financials = { activeTab: 'financials', chartBuilder: { groups: [], error: 'None.' } };
const settled = () =>
	new Promise((done) => {
		setTimeout(done, 50);
	});
const focusIn = (selector: string) =>
	document.activeElement !== null &&
	document.querySelector(selector)!.contains(document.activeElement);

beforeEach(async () => {
	await page.viewport(1440, 900);
	nav.invalidateAll.mockReset().mockResolvedValue();
	const real = window.fetch;
	vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		// vitest's own requests.
		return url.startsWith('/')
			? Promise.resolve(new Response(null, { status: 404 }))
			: real(input, init);
	});
});

describe('“Try again” on a part that is loaded with the page', () => {
	const PART = 'section[aria-labelledby="statements"]';

	it('keeps its focus while it asks, and asks once', async () => {
		open({ ...financials, statements: statements('failed') });
		await again.click();
		const button = document.activeElement;
		expect(button?.textContent?.trim()).toBe('Try again');
		const end = loading(() => Promise.resolve());
		await userEvent.keyboard('{Enter}');
		await settled();
		await userEvent.keyboard('{Enter}');
		await settled();
		// The click, and the first of the two.
		expect(nav.invalidateAll).toHaveBeenCalledTimes(2);
		expect(document.activeElement).toBe(button);
		end();
		await settled();
		expect(document.activeElement).toBe(button);
	});

	it('stays in the part that has loaded, and says so once', async () => {
		const { told, show } = open({ ...financials, statements: statements('failed') });
		const end = loading(() => show({ statements: statements('') }));
		await again.click();
		await settled();
		expect(told).toEqual([]);
		end();
		await expect.element(page.getByText('Free cash flow')).toBeVisible();
		await settled();
		expect(focusIn(PART)).toBe(true);
		// In the card itself, not at the top of all three.
		expect(document.activeElement?.textContent).not.toContain('Total assets');
		expect(told).toEqual([LOADED]);
	});

	it('says that it failed again, each time', async () => {
		const { told } = open({ ...financials, statements: statements('failed') });
		await again.click();
		await settled();
		expect(told).toEqual([FAILED]);
		await again.click();
		await settled();
		expect(told).toEqual([FAILED, FAILED]);
	});

	it('stays in the part when none of it loads any more', async () => {
		const { told, show } = open({ ...financials, statements: statements('failed') });
		loading(() => show({ statements: statements('failed', 'failed') }))();
		await again.click();
		await expect.element(page.getByText('Total assets')).not.toBeInTheDocument();
		await settled();
		expect(focusIn(PART)).toBe(true);
		expect(told).toEqual([FAILED]);
	});

	it('stays in a tab that is one part', async () => {
		const ownership = (trouble: Trouble) =>
			({
				hasData: false,
				trouble,
				insider: { present: false },
				institutional: { present: false },
				congress: { present: false }
			}) as unknown as OwnershipTabVM;
		const { told, show } = open({ activeTab: 'ownership', ownership: ownership('refused') });
		loading(() => show({ ownership: ownership('') }))();
		await again.click();
		await expect.element(page.getByText('No ownership filings')).toBeVisible();
		await settled();
		expect(focusIn('.stock-ownership-tab')).toBe(true);
		expect(told).toEqual([LOADED]);
	});
});

describe('“Try again”, and then another stock before the answer', () => {
	const analysis = emptyAnalysisTab();

	it.each([
		['loads', '' as const, []],
		['fails', 'failed' as const, [FAILED]]
	])(
		'says of a part that comes later only that it failed (it %s)',
		async (_name, trouble, said) => {
			const { told, show } = open({ activeTab: 'valuation', analysis }, forecast('failed'));
			loading(() => show({}, new Promise(() => {})))();
			await again.click();
			await expect.element(page.getByText('Loading…')).toBeInTheDocument();
			await settled();
			let settle!: (value: ForecastTabVM) => void;
			const late = new Promise<ForecastTabVM>((resolve) => {
				settle = resolve;
			});
			await show({ symbol: 'AMD' }, late);
			settle(forecast(trouble));
			await expect.element(page.getByText('Loading…')).not.toBeInTheDocument();
			await settled();
			expect(told).toEqual(said);
		}
	);

	it('says nothing of a part that is loaded with the page', async () => {
		const { told, show } = open({ ...financials, statements: statements('failed') });
		const end = loading(() => Promise.resolve());
		await again.click();
		await show({ symbol: 'AMD', statements: statements('') });
		end();
		await settled();
		expect(told).toEqual([]);
	});
});

describe('“Try again” on a part that comes later', () => {
	const PART = 'section[aria-labelledby="forecast"]';
	const analysis = emptyAnalysisTab();

	it.each([
		['it has loaded', '' as const, LOADED],
		['it failed again', 'failed' as const, FAILED]
	])('keeps the focus in the part, and says once that %s', async (_name, trouble, sentence) => {
		const { told, show } = open({ activeTab: 'valuation', analysis }, forecast('failed'));
		let settle!: (value: ForecastTabVM) => void;
		const late = new Promise<ForecastTabVM>((resolve) => {
			settle = resolve;
		});
		loading(() => show({}, late))();
		await again.click();
		await expect.element(page.getByText('Loading…')).toBeInTheDocument();
		await settled();
		expect(focusIn(PART)).toBe(true);
		expect(told).toEqual([]);
		settle(forecast(trouble));
		await expect.element(page.getByText('Loading…')).not.toBeInTheDocument();
		await settled();
		expect(focusIn(PART)).toBe(true);
		expect(told).toEqual([sentence]);
	});

	it.each([
		['did not load', () => Promise.resolve(forecast('failed'))],
		['broke off', () => Promise.reject(new Error('broken'))]
	])('says once that a part %s, asked for again or not', async (_name, late) => {
		const { told, show } = open({ activeTab: 'valuation', analysis });
		await show({}, late());
		await expect.element(again).toBeVisible();
		await settled();
		expect(told).toEqual([FAILED]);
		expect(document.activeElement).toBe(document.body);
	});

	it('says nothing of a part that has loaded and that nobody asked for again', async () => {
		const { told, show } = open({ activeTab: 'valuation', analysis });
		await show({}, Promise.resolve(forecast('')));
		await expect.element(page.getByText('Base scenario')).toBeVisible();
		await settled();
		expect(told).toEqual([]);
		expect(document.activeElement).toBe(document.body);
	});
});
