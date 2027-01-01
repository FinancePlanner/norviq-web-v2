import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../layout.css';
import {
	emptyIBKRVM,
	emptyTelegramVM,
	type IBKRConnectionVM,
	type IntegrationsViewModel
} from '#lib/features/settings-admin/integrations/types.js';
import Page from './+page.svelte';

function vmWith(ibkr: IBKRConnectionVM): IntegrationsViewModel {
	return {
		brokers: [],
		ibkr,
		mcp: {
			isPro: true,
			hasTokens: false,
			tokenCount: 0,
			liveCount: 0,
			lastActivity: '',
			scopes: [],
			agents: [],
			loadError: false,
			needsPro: false,
			empty: true
		},
		telegram: emptyTelegramVM(),
		appStoreURL: '',
		hasLoadError: false,
		errorMessage: '',
		successMessage: ''
	};
}

function ibkrRow(status: string): IBKRConnectionVM {
	return {
		...emptyIBKRVM(),
		hasConnection: true,
		status,
		statusLabel: status,
		isConnected: status === 'connected'
	};
}

const cases: [string, IBKRConnectionVM][] = [
	['connected', ibkrRow('connected')],
	['error', ibkrRow('error')],
	['disconnected', ibkrRow('disconnected')],
	['absent', emptyIBKRVM()]
];

describe('Settings > Integrations IBKR section', () => {
	it.each(cases)('shows the import notice when the row is %s', async (_name, ibkr) => {
		render(Page, { props: { data: { vm: vmWith(ibkr) }, form: null, params: {} } as never });

		await expect.element(page.getByText('Import IBKR holdings')).toBeInTheDocument();
		await expect
			.element(
				page.getByText(
					'Screenshot your positions in the IBKR app or Client Portal and import them from your portfolio. Statement import with full trade history is coming next.'
				)
			)
			.toBeInTheDocument();
		const link = page.getByRole('link', { name: 'Import from broker' });
		await expect.element(link).toHaveAttribute('href', '/portfolio/import');

		expect(document.querySelector('input[name="token"]')).toBeNull();
		expect(document.querySelector('input[name="queryId"]')).toBeNull();
		expect(document.body.textContent).not.toContain('Sync now');
		expect(document.body.textContent).not.toContain('Connect a broker above');
		expect(document.querySelector('a[href^="mailto:reportingintegration@"]')).toBeNull();
	});

	it.each([
		['connected', true],
		['error', true],
		['disconnected', false],
		['absent', false]
	])('Disconnect is offered only for connected/error rows (%s)', async (name, shown) => {
		const ibkr = cases.find(([n]) => n === name)![1];
		render(Page, { props: { data: { vm: vmWith(ibkr) }, form: null, params: {} } as never });
		await expect.element(page.getByText('Import IBKR holdings')).toBeInTheDocument();
		expect(document.querySelector('form[action="?/ibkrDisconnect"]') !== null).toBe(shown);
	});

	it('has no gap between the levels of its titles', () => {
		render(Page, {
			props: { data: { vm: vmWith(emptyIBKRVM()) }, form: null, params: {} } as never
		});
		const levels = [...document.querySelectorAll('h1, h2, h3, h4')].map((h) => h.localName);
		expect(levels).toEqual(['h1', 'h2', 'h2']);
		const title = document.querySelector('h2')!;
		expect(title.textContent).toBe('AI assistants');
		const style = getComputedStyle(title);
		// As large as the title of any other card in Settings.
		expect([style.fontSize, style.fontWeight]).toEqual(['17px', '600']);
	});

	it('describes importing holdings, not syncing', async () => {
		render(Page, {
			props: { data: { vm: vmWith(emptyIBKRVM()) }, form: null, params: {} } as never
		});
		await expect
			.element(
				page.getByText('Import holdings from your broker with screenshots, a CSV export, or Q.')
			)
			.toBeInTheDocument();
		expect(document.body.textContent).not.toContain('Sync holdings from supported brokers');
	});

	it('Disconnect confirm mentions CSV imports labelled IBKR', () => {
		const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
		render(Page, {
			props: { data: { vm: vmWith(ibkrRow('connected')) }, form: null, params: {} } as never
		});
		(document.querySelector('form[action="?/ibkrDisconnect"] button') as HTMLButtonElement).click();
		expect(confirm).toHaveBeenCalledWith(
			expect.stringContaining('IBKR holdings will be removed, including CSV imports labelled IBKR.')
		);
		confirm.mockRestore();
	});
});
