import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import PositionActionPanel from './PositionActionPanel.svelte';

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
		expect(onrequest).toHaveBeenCalledWith('DELETE', url);
		confirm.mockRestore();
	});
});
