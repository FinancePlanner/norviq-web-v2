import { afterEach, expect, test, vi } from 'vitest';
import { billingPage } from './billing-client.js';

const pkg = { identifier: 'pro_monthly' };
vi.mock('@revenuecat/purchases-js', () => ({
	Purchases: {
		configure: () => ({
			getOfferings: () => Promise.resolve({ current: { availablePackages: [pkg] } }),
			purchase: () => Promise.resolve({})
		})
	}
}));
vi.mock('$app/navigation', () => ({ refreshAll: vi.fn<() => Promise<void>>() }));
vi.mock('./analytics/index.js', () => ({ capture: vi.fn<() => void>() }));

afterEach(() => {
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

test('after a purchase the browser itself goes on, so it ends where the server sends it', async () => {
	const fetched = vi
		.spyOn(window, 'fetch')
		.mockImplementation(() => Promise.resolve(Response.json({})));
	let sent: object | undefined;
	vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (
		this: HTMLFormElement
	) {
		const { method, isConnected } = this;
		sent = { method, isConnected, action: this.getAttribute('action') };
	});
	document.body.innerHTML = `
		<div data-rc-api-key="key" data-app-user-id="user" data-continue-url="/onboarding/paywall/continue">
			<button data-action="purchase" data-product-id="pro_monthly">Subscribe</button>
		</div>`;
	const root = document.querySelector('div')!;
	billingPage()(root);
	root.querySelector('button')!.click();

	await vi.waitFor(() => expect(sent).toBeDefined());
	expect(sent).toEqual({
		method: 'post',
		isConnected: true,
		action: '/onboarding/paywall/continue'
	});
	expect(fetched.mock.calls.map(([url]) => url)).toEqual(['/billing/restore']);
});
