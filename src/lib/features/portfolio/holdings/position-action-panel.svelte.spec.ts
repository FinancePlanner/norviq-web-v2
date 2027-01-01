import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import AddPositionPanel from './AddPositionPanel.svelte';
import { failureSentence, positionAction, unsure, type Change } from './client.js';
import PositionActionPanel from './PositionActionPanel.svelte';
// oxlint-disable-next-line import/no-unassigned-import -- registers the dictionary
import '#lib/i18n/register-pt-PT.js';
import { translate } from '#lib/i18n/index.js';

const app = vi.hoisted(() => ({ locale: 'en' as 'en' | 'pt-PT' }));
vi.mock('$app/state', () => ({
	page: {
		get data() {
			return { locale: app.locale };
		}
	}
}));

const form = {
	id: 'id-a',
	stockID: 'id-a',
	symbol: 'VTI',
	category: 'etf',
	shares: '1',
	maxShares: '1',
	buyPrice: '90',
	sellPrice: '90',
	buyDate: '2026-01-02',
	sellDate: '2026-01-02',
	notes: '',
	targetID: 't-1',
	targetPrice: '120',
	direction: 'above',
	range: '1Y',
	error: '',
	showProGate: false,
	portfolioID: 'p2'
};

describe('the panels of a portfolio named in the address', () => {
	it.each(['edit', 'sell', 'alert'] as const)('%s sends it with the form', async (panel) => {
		await render(PositionActionPanel, {
			result: { panel, form },
			onsubmit: vi.fn<() => void>(),
			onrequest: vi.fn<() => void>()
		});
		expect(document.querySelector<HTMLInputElement>('input[name="return_portfolio"]')?.value).toBe(
			'p2'
		);
	});

	it.each([
		['edit', 'Delete position', '/portfolio/positions/id-a?portfolio=p2&range=1Y'],
		['alert', 'Remove alert', '/portfolio/targets/t-1?portfolio=p2&range=1Y']
	] as const)('%s asks to delete with it', async (panel, button, url) => {
		const onrequest = vi.fn<() => void>();
		await render(PositionActionPanel, {
			result: { panel, form },
			onsubmit: vi.fn<() => void>(),
			onrequest
		});
		const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
		await userEvent.click(page.getByRole('button', { name: button }));
		expect(onrequest).toHaveBeenCalledWith(
			panel === 'edit' ? 'delete' : 'remove-alert',
			'DELETE',
			url
		);
		confirm.mockRestore();
	});
});

describe('the category in the edit form', () => {
	const field = () => document.querySelector<HTMLElement>('select[name="category"]')!;
	const select = () => field() as unknown as HTMLSelectElement;
	const names = () => [...select().options].map((o) => o.text);
	const chosen = () => new FormData(document.querySelector('form')!).get('category');
	const three = ['Stock', 'ETF', 'Crypto'];
	const open = (category: string) =>
		render(PositionActionPanel, {
			result: { panel: 'edit', form: { ...form, category } },
			onsubmit: vi.fn<() => void>(),
			onrequest: vi.fn<() => void>()
		});
	afterEach(() => {
		app.locale = 'en';
	});

	it.each([
		['bond', 'Bond', 'Obrigação'],
		['mutual_fund', 'Mutual fund', 'Fundo de investimento'],
		['cash', 'Cash', 'Liquidez'],
		['real_estate', 'Real estate / REIT', 'Imobiliário / REIT'],
		['commodity', 'Commodity', 'Matéria-prima'],
		// Newer than this page: its own word, in both languages.
		['private_equity', 'Private equity', 'Private equity']
	])('keeps the stored one (%s)', async (category, english, portuguese) => {
		const { unmount } = await open(category);
		expect(names()).toEqual([...three, english]);
		expect([select().value, chosen()]).toEqual([category, category]);
		await unmount();
		app.locale = 'pt-PT';
		await open(category);
		expect(select().selectedOptions[0].text).toBe(portuguese);
	});

	it.each(['stock', 'etf', 'crypto'])(
		'has only the three for one of them (%s)',
		async (category) => {
			await open(category);
			expect(names()).toEqual(three);
			expect(chosen()).toBe(category);
		}
	);

	it('still offers the stored one after another was refused', async () => {
		const { rerender } = await open('bond');
		await userEvent.selectOptions(field(), 'etf');
		expect(chosen()).toBe('etf');
		const refused = { ...form, category: 'etf', error: 'No.' };
		await rerender({ result: { panel: 'edit', form: refused } });
		expect(chosen()).toBe('etf');
		expect(names()).toEqual([...three, 'Bond']);
	});
});

describe('a form submitted twice', () => {
	const answers: ((res: Response) => void)[] = [];
	const onsubmit = async (
		_change: Change,
		element: HTMLFormElement,
		method: 'POST' | 'PUT' | 'DELETE' = 'POST',
		url = '/portfolio/positions'
	) => {
		await positionAction(url, method, element);
	};

	it.each(['edit', 'sell', 'alert', 'add'] as const)('%s is sent once', async (name) => {
		answers.length = 0;
		// Every request waits here: nothing may reach a server.
		const fetched = vi.spyOn(window, 'fetch').mockImplementation(
			() =>
				new Promise<Response>((resolve) => {
					answers.push(resolve);
				})
		);
		try {
			if (name === 'add')
				await render(AddPositionPanel, {
					form: { ...form, currentPortfolioValue: 0 },
					onsubmit: (element) => onsubmit('add', element)
				});
			else
				await render(PositionActionPanel, {
					result: { panel: name, form },
					onsubmit,
					onrequest: vi.fn<() => void>()
				});
			const element = document.querySelector('form')!;
			element.requestSubmit();
			element.requestSubmit();
			expect(fetched).toHaveBeenCalledTimes(1);
			// One that failed can be sent again.
			answers[0](new Response(null, { status: 502 }));
			await vi.waitFor(() => {
				element.requestSubmit();
				expect(fetched).toHaveBeenCalledTimes(2);
			});
		} finally {
			fetched.mockRestore();
		}
	});
});

describe('a form whose save fails', () => {
	const save = (name: string) => `Failed to ${name}. Check your connection and try again.`;
	const refused = {
		edit: save('update position'),
		sell: save('sell shares'),
		alert: save('save price alert'),
		add: save('create position')
	};
	const maybe =
		'No answer from Norviq. This may have been saved: check your holdings before you try again.';
	const maybeAlert =
		'No answer from Norviq. This may have been saved: check your alerts before you try again.';
	const unanswered = { edit: maybe, sell: maybe, add: maybe, alert: maybeAlert };
	const alerts = () =>
		[...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent.trim());

	for (const [how, answer, reasons] of [
		['a 500', () => Promise.resolve(new Response(null, { status: 500 })), refused],
		['a 409', () => Promise.resolve(new Response('no', { status: 409 })), refused],
		['no network', () => Promise.reject(new TypeError('offline')), unanswered],
		['half an answer', () => Promise.resolve(new Response('{"redir')), unanswered]
	] as const)
		it.each(['edit', 'sell', 'alert', 'add'] as const)(
			`%s says so after ${how}, keeps what was typed and can be sent again`,
			async (name) => {
				const fetched = vi.spyOn(window, 'fetch').mockImplementation(answer);
				const sent = async (change: Change, element: HTMLFormElement) =>
					failureSentence(change, await positionAction('/x', 'POST', element));
				try {
					if (name === 'add')
						await render(AddPositionPanel, {
							form: { ...form, currentPortfolioValue: 0 },
							onsubmit: (element) => sent('add', element)
						});
					else
						await render(PositionActionPanel, {
							result: { panel: name, form },
							onsubmit: (change, element) => sent(change, element),
							onrequest: vi.fn<() => void>()
						});
					const field = document.querySelector<HTMLInputElement>(
						name === 'alert' ? 'input[name="target_price"]' : 'input[name="shares"]'
					)!;
					await userEvent.fill(field, '0.5');
					const element = document.querySelector('form')!;
					element.requestSubmit();
					await vi.waitFor(() => expect(alerts()).toEqual([reasons[name]]));
					expect(field.isConnected && field.value).toBe('0.5');

					fetched.mockResolvedValue(Response.json({ redirect: '/portfolio' }));
					element.requestSubmit();
					await vi.waitFor(() => expect(alerts()).toEqual([]));
					expect(fetched).toHaveBeenCalledTimes(2);
				} finally {
					fetched.mockRestore();
				}
			}
		);

	it.each([
		[
			'delete',
			'O Norviq não respondeu. A operação pode ter sido concluída: verifique as suas posições antes de tentar novamente.'
		],
		[
			'remove-alert',
			'O Norviq não respondeu. A operação pode ter sido concluída: verifique os seus alertas antes de tentar novamente.'
		]
	] as const)('says so in Portuguese as well (%s)', (change, sentence) => {
		expect(translate('pt-PT', failureSentence(change, 'unanswered'))).toBe(sentence);
	});

	it.each([
		[
			'delete',
			'No answer from Norviq. This may have gone through: check your holdings before you try again.'
		],
		[
			'remove-alert',
			'No answer from Norviq. This may have gone through: check your alerts before you try again.'
		]
	] as const)('does not call a %s refused that may be done', async (change, sentence) => {
		const fetched = vi.spyOn(window, 'fetch');
		for (const answer of [
			() => Promise.reject(new TypeError('offline')),
			() => Promise.resolve(new Response(null, { status: 504 }))
		]) {
			fetched.mockImplementation(answer);
			expect(failureSentence(change, await positionAction('/x', 'DELETE'))).toBe(sentence);
			expect(unsure(sentence)).toBe(true);
		}
		fetched.mockRestore();
	});

	it.each([
		['edit', 'Delete position', "Couldn't delete the position. Try again."],
		['alert', 'Remove alert', 'Failed to remove alert']
	] as const)('says so in %s for “%s” as well', async (panel, button, sentence) => {
		const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
		await render(PositionActionPanel, {
			result: { panel, form },
			onsubmit: vi.fn<() => void>(),
			onrequest: (change) => Promise.resolve(failureSentence(change, 'refused'))
		});
		await userEvent.click(page.getByRole('button', { name: button }));
		await vi.waitFor(() => expect(alerts()).toEqual([sentence]));
		confirm.mockRestore();
	});
});
