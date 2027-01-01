import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import type { RebalancingViewModel } from '#lib/features/portfolio/automation/types.js';
import Page from './+page.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const { innerWidth, innerHeight } = window;
afterEach(async () => {
	document.documentElement.classList.remove('dark');
	await page.viewport(innerWidth, innerHeight);
});

const leaf = (id: string, symbol: string, targetBasisPoints: number) => ({
	id,
	kind: 'security',
	symbol,
	name: symbol + ' fund',
	targetBasisPoints,
	sortOrder: 0
});
const portfolio = { id: 'p1', name: 'Main Portfolio' };
const vm = {
	portfolios: [portfolio],
	selected: portfolio,
	overview: {
		totalValue: 17865.43,
		baseCurrency: 'USD',
		severity: 'breached',
		totalDriftBasisPoints: 9014,
		priceQuality: 'live',
		pricedAt: null,
		rows: [],
		warnings: [],
		openAlertCount: 0,
		model: {
			id: 'm1',
			revision: 1,
			name: 'Core allocation',
			groupingMode: 'custom',
			minimumTradeAmount: 10,
			defaultTargetThresholdBasisPoints: 500,
			totalThresholdBasisPoints: 300,
			fractionalSharesEnabled: true,
			flatFee: 0,
			buckets: [
				{
					id: 'b1',
					name: 'Stocks',
					targetBasisPoints: 6000,
					sortOrder: 0,
					leaves: [leaf('l1', 'VTI', 6000)]
				}
			]
		}
	},
	models: [],
	simulation: null,
	plans: [],
	history: {
		completedCount: 0,
		averageDriftBeforeBasisPoints: 0,
		averageDriftAfterBasisPoints: 0,
		averageDaysBetweenRebalances: null
	},
	alerts: [],
	preferences: { pushEnabled: false },
	cashFlow: 0,
	notice: '',
	error: ''
} as unknown as RebalancingViewModel;

const show = (extra: Record<string, unknown> = {}) =>
	render(Page, { props: { data: { vm: { ...vm, ...extra } }, form: null, params: {} } as never });

/** What a colour looks like on screen, over whatever is painted under it. */
function painted(layers: string[]): number[] {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const context = canvas.getContext('2d', { willReadFrequently: true })!;
	for (const colour of layers) {
		context.fillStyle = colour;
		context.fillRect(0, 0, 1, 1);
	}
	return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
}
const luminance = (rgb: number[]) => {
	const [r, g, b] = rgb.map((v) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function contrast(element: Element): number {
	const backgrounds: string[] = [];
	for (let el: Element | null = element; el; el = el.parentElement)
		backgrounds.unshift(getComputedStyle(el).backgroundColor);
	const under = [getComputedStyle(document.body).backgroundColor, ...backgrounds];
	const back = luminance(painted(under));
	const front = luminance(painted([...under, getComputedStyle(element).color]));
	return (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
}

beforeEach(() => {
	app.page.data.locale = 'en';
});

describe('Rebalancing', () => {
	it.each([320, 390, 1440])(
		'keeps every field of the policy inside its card at %ipx',
		async (width) => {
			await page.viewport(width, 900);
			show();
			// A holding added to a group, and a new group with its first holding.
			await page.getByRole('button', { name: '+ Add holding' }).click();
			await page.getByRole('button', { name: 'Add group' }).click();
			const card = document.querySelector('[aria-labelledby="policy-title"]')!;
			const edge =
				card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight);
			const out = [
				...card.querySelectorAll<HTMLElement>('input:not([type=hidden]), select, button')
			]
				.map((el) => [
					el.getAttribute('aria-label') ?? el.getAttribute('name') ?? el.textContent,
					Math.round(el.getBoundingClientRect().right - edge)
				])
				.filter(([, past]) => (past as number) > 0);
			expect(out).toEqual([]);
		}
	);

	it.each(['light', 'dark'])('names the shown portfolio readably in %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		show();
		const chip = page.getByRole('link', { name: 'Main Portfolio' });
		await expect.element(chip).toBeVisible();
		expect(contrast(chip.element())).toBeGreaterThanOrEqual(4.5);
	});

	it.each([390, 1440])('shows each target percent whole at %ipx', async (width) => {
		await page.viewport(width, 900);
		show();
		await expect.element(page.getByRole('textbox', { name: 'Group name' })).toBeVisible();
		const measure = document.createElement('canvas').getContext('2d')!;
		const cut = [...document.querySelectorAll<HTMLInputElement>('input[name$="Target[]"]')]
			.filter((field) => {
				const style = getComputedStyle(field);
				measure.font = style.font;
				// A single holding can be the whole group, and a number field keeps room for its arrows.
				const room =
					field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 15;
				return measure.measureText('100,00').width > room;
			})
			.map((field) => field.getAttribute('aria-label'));
		expect(cut).toEqual([]);
	});

	it.each([
		[390, 'en'],
		[1440, 'en'],
		[390, 'pt-PT'],
		[1440, 'pt-PT']
	])('shows each choice whole at %ipx in %s', async (width, language) => {
		app.page.data.locale = language;
		await page.viewport(width, 900);
		show();
		await expect.poll(() => document.querySelector('[name="bucketName[]"]')).toBeTruthy();
		const measure = document.createElement('canvas').getContext('2d')!;
		const selects = Array.from(
			document.querySelectorAll('[aria-labelledby="policy-title"] select')
		) as unknown as HTMLSelectElement[];
		const cut = selects
			.filter((field) => {
				const style = getComputedStyle(field as unknown as HTMLElement);
				measure.font = style.font;
				const room =
					field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
				return measure.measureText(field.selectedOptions[0].text).width > room;
			})
			.map((field) => field.selectedOptions[0].text);
		expect(cut).toEqual([]);
	});

	it('writes the portfolio value with separators, in its own currency', async () => {
		show();
		await expect.element(page.getByText('$17,865.43')).toBeVisible();
	});

	const trade = (side: string, symbol: string, price: number | undefined, notional: number) => ({
		side,
		symbol,
		quantity: 2,
		price,
		notional,
		currency: 'USD'
	});
	const busy = {
		overview: {
			...vm.overview,
			pricedAt: '2026-10-29T00:00:00.000Z',
			rows: [
				{
					label: 'Stocks',
					currentBasisPoints: 0,
					targetBasisPoints: 6000,
					driftBasisPoints: -6000,
					driftValue: -10719.26,
					severity: 'breached',
					children: []
				}
			],
			warnings: [{ message: 'Some prices are delayed.' }]
		},
		simulation: {
			baseCurrency: 'USD',
			driftBeforeBasisPoints: 9014,
			driftAfterBasisPoints: 0,
			estimatedFees: 12.5,
			estimatedRealizedGainLoss: -1234.5,
			trades: [trade('sell', 'VTI', 250, 1500.25), trade('buy', 'BND', undefined, 12.5)]
		},
		plans: [
			{
				id: 'plan1',
				name: 'October',
				status: 'draft',
				createdAt: '2026-10-29T00:00:00.000Z',
				trades: [],
				driftBeforeBasisPoints: 100,
				driftAfterBasisPoints: 0,
				estimatedFees: 0,
				baseCurrency: 'USD'
			}
		]
	};

	it('writes every amount and date for a reader', async () => {
		show(busy);
		await expect.element(page.getByText('as of 29 Oct 2026')).toBeVisible();
		const text = document.querySelector('#rebalancing-page')!.textContent;
		for (const amount of ['\u2212$10,719.26', '$12.50', '\u2212$1,234.50', '$250.00', '$1,500.25'])
			expect(text).toContain(amount);
		expect(text).toContain('2 shares @ \u2014'.replace('2', '2.0000'));
		expect(text).not.toMatch(/USD \u2212?-?\d|\d{4}-\d{2}-\d{2}T|NaN/);
	});

	it.each(['light', 'dark'])('reads every policy field in %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		show(busy);
		await page.getByRole('button', { name: '+ Add holding' }).click();
		await page.getByRole('button', { name: 'Add group' }).click();
		const fields = Array.from(
			document.querySelectorAll(
				'#rebalance-groups input:not([type=hidden]), [name="overrideAmount[]"]:not([type=hidden])'
			)
		);
		expect(fields.length).toBeGreaterThan(6);
		const plain = document.querySelector('[name="assetThreshold"]')!;
		const pale = fields
			.filter(
				(field) =>
					contrast(field) < 4.5 ||
					getComputedStyle(field).borderTopColor !== getComputedStyle(plain).borderTopColor ||
					getComputedStyle(field).backgroundColor !== getComputedStyle(plain).backgroundColor
			)
			.map((field) => field.getAttribute('aria-label'));
		expect(pale).toEqual([]);
	});

	it('gives the two policy buttons one height', async () => {
		await page.viewport(390, 900);
		show();
		const height = (name: string) =>
			page.getByRole('button', { name }).element().getBoundingClientRect().height;
		await expect.element(page.getByRole('button', { name: 'Save policy' })).toBeVisible();
		expect(height('Add group')).toBe(height('Save policy'));
	});

	it.each([
		[390, 16],
		[1440, 20]
	])('pads the overview once at %ipx', async (width, pad) => {
		await page.viewport(width, 900);
		show(busy);
		await expect.element(page.getByText('Current vs target')).toBeVisible();
		const section = document.querySelector('[aria-labelledby="drift-title"]')!;
		expect(getComputedStyle(section).padding).toBe('0px');
		const panes = [...section.firstElementChild!.children, section.lastElementChild!];
		expect(panes.length).toBe(3);
		for (const pane of panes)
			expect(
				Math.round(
					pane.firstElementChild!.getBoundingClientRect().left - pane.getBoundingClientRect().left
				)
			).toBe(pad);
		expect(getComputedStyle(panes[2]).paddingTop).toBe(pad + 'px');
	});

	it.each([
		['en', 390],
		['pt-PT', 390],
		['en', 1440],
		['pt-PT', 1440]
	])('leaves no hole beside the smallest trade in %s at %ipx', async (language, width) => {
		app.page.data.locale = language;
		await page.viewport(width, 900);
		show();
		await expect.poll(() => document.querySelector('[name="minimumTradeAmount"]')).toBeTruthy();
		const right = (name: string) =>
			document.querySelector(`[name="${name}"]`)!.getBoundingClientRect().right;
		expect(right('minimumTradeAmount')).toBe(right('totalThreshold'));
	});

	it.each([
		['en', 'Security'],
		['pt-PT', 'T\u00edtulo']
	])('names the holding kind in %s', async (language, word) => {
		app.page.data.locale = language;
		show();
		await expect.poll(() => document.querySelector('[name="leafKind[]"]')).toBeTruthy();
		const kind = () =>
			Array.from(
				document.querySelectorAll('[name="leafKind[]"]')
			) as unknown as HTMLSelectElement[];
		expect(kind()[0].selectedOptions[0].text).toBe(word);
		await page.getByRole('button', { name: /^\+ / }).click();
		await expect.poll(() => kind().length).toBe(2);
		expect(kind()[1].selectedOptions[0].text).toBe(word);
	});

	it.each(['light', 'dark'])('keeps six long portfolio names in their box, %s', async (theme) => {
		document.documentElement.classList.toggle('dark', theme === 'dark');
		await page.viewport(390, 900);
		const portfolios = Array.from({ length: 6 }, (_, i) => ({
			id: 'p' + (i + 1),
			name: `Retirement and long term savings ${i + 1}`
		}));
		show({ portfolios });
		const links = page.getByRole('link', { name: /long term savings/ });
		await expect.element(links.first()).toBeVisible();
		const nav = document.querySelector('[aria-label="Portfolio scope"]')!;
		const box = nav.getBoundingClientRect();
		expect(box.right).toBeLessThanOrEqual(nav.parentElement!.getBoundingClientRect().right);
		for (const link of links.elements()) {
			expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
			expect(link.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom);
			expect(link.scrollWidth).toBeLessThanOrEqual(link.clientWidth);
			expect(contrast(link)).toBeGreaterThanOrEqual(4.5);
		}
	});

	it('keeps the notes at the end of a card header quiet', () => {
		show(busy);
		const muted = getComputedStyle(page.getByText('Current portfolio value').element()).color;
		for (const note of ['Planning only', '0 alerts']) {
			const style = getComputedStyle(page.getByText(note).element());
			expect(style.color).toBe(muted);
			expect(style.fontWeight).not.toBe('600');
		}
	});

	it.each([
		['America/New_York', '29 Oct 2026, 7:30\u00a0PM'],
		['Europe/Athens', '30 Oct 2026, 1:30\u00a0AM']
	])('says when prices and plans are from, in %s', (timezone, written) => {
		const late = '2026-10-29T23:30:00.000Z';
		render(Page, {
			props: {
				data: {
					vm: {
						...vm,
						...busy,
						overview: { ...busy.overview, pricedAt: late },
						plans: [{ ...busy.plans[0], createdAt: late }]
					},
					timezone
				},
				form: null,
				params: {}
			} as never
		});
		const text = document.querySelector('#rebalancing-page')!.textContent;
		expect(text).toContain('as of ' + written);
		expect(text.split(written).length).toBe(3);
	});

	it.each([320, 390, 1440])(
		'shows the first holding of a new group whole at %ipx',
		async (width) => {
			await page.viewport(width, 900);
			show();
			await page.getByRole('button', { name: 'Add group' }).click();
			await expect
				.poll(() => document.querySelectorAll('[data-rebalance-group]').length)
				.toBe(2);
			const groups = document.querySelectorAll('[data-rebalance-group]');
			const field = (group: number, name: string) =>
				groups[group].querySelector(`[name="${name}"]`) as unknown as HTMLInputElement;
			const measure = document.createElement('canvas').getContext('2d')!;
			const cut = (
				[
					['leafSymbol[]', 'VWCE.DE'],
					['leafSymbol[]', field(1, 'leafSymbol[]').placeholder],
					['leafName[]', field(1, 'leafName[]').placeholder]
				] as const
			).filter(([name, words]) => {
				const input = field(1, name);
				const style = getComputedStyle(input as unknown as HTMLElement);
				measure.font = style.font;
				const room =
					input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
				return measure.measureText(words).width > room;
			});
			expect(cut).toEqual([]);
			// The same shape as a saved holding.
			for (const name of ['leafSymbol[]', 'leafTarget[]', 'leafName[]'])
				expect((field(1, name) as unknown as Element).getBoundingClientRect().width).toBe(
					(field(0, name) as unknown as Element).getBoundingClientRect().width
				);
		}
	);
});
