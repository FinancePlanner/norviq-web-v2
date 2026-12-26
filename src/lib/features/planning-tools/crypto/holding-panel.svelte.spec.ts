import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import CryptoHoldingPanel from './CryptoHoldingPanel.svelte';

// The browser must accept what the server prefills: a min above the stored
// value would block saving the untouched form.
it.each(['0.125', '0.00005', '0.00001234', '0.12345678', '1234.5', '2', '0.000000001'])(
	'submits a prefilled %s unchanged',
	async (value) => {
		const { container } = await render(CryptoHoldingPanel, {
			vm: {
				itemID: '6f1c2b3a-0000-4000-8000-0000000000aa',
				symbol: 'BTCUSD',
				name: 'Bitcoin',
				quantity: value,
				avgCost: value,
				assets: [],
				isEdit: true,
				error: ''
			}
		});
		const form = container.querySelector<HTMLFormElement>('form.portfolio-form')!;
		const data = new FormData(form);
		expect([data.get('quantity'), data.get('average_buy_price')]).toEqual([value, value]);
		expect(form.checkValidity()).toBe(true);
	}
);
