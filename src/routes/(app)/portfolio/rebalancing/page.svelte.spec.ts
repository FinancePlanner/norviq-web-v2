import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../../../layout.css';
import '../../../../lib/i18n/register-pt-PT.js';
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

const show = () => render(Page, { props: { data: { vm }, form: null, params: {} } as never });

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
});
