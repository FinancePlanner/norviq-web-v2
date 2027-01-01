import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { capture } from './analytics/index.js';
import { billingPage } from './billing-client.js';
import { refreshAll } from '$app/navigation';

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

const CONTINUE = '/onboarding/paywall/continue';
/** The forms the browser was told to send. */
let sent: object[];
/** What was fetched, and the answers by path. */
let asked: string[];
let answers: Record<string, () => Response>;

beforeEach(() => {
	sent = [];
	asked = [];
	answers = {
		'/billing/restore': () => Response.json({ isPremium: true }),
		'/api/v1/billing/me': () => Response.json({ isPremium: true })
	};
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	vi.spyOn(window, 'fetch').mockImplementation((url) => {
		asked.push(url as string);
		return Promise.resolve(answers[url as string]());
	});
	vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (
		this: HTMLFormElement
	) {
		const { method, isConnected } = this;
		sent.push({ method, isConnected, action: this.getAttribute('action') });
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.mocked(capture).mockClear();
	vi.mocked(refreshAll).mockClear();
	document.body.replaceChildren();
});

function buy(continueURL?: string) {
	document.body.innerHTML = `
		<div data-rc-api-key="key" data-app-user-id="user">
			<p id="billing-error" hidden></p>
			<button data-action="purchase" data-product-id="pro_monthly">Subscribe</button>
		</div>`;
	const root = document.querySelector('div')!;
	if (continueURL) root.dataset.continueUrl = continueURL;
	billingPage()(root);
	root.querySelector('button')!.click();
}
const goneOn = [{ method: 'post', isConnected: true, action: CONTINUE }];
const purchased = [['subscription_purchased', { product_id: 'pro_monthly' }]];
const followed = () => {
	const page = new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
	return Object.defineProperty(page, 'redirected', { value: true });
};

const waiting = () => vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
/** Lets the next look at the subscription happen. */
async function look() {
	await waiting();
	await vi.advanceTimersByTimeAsync(5000);
}

test('after a purchase the browser itself goes on, so it ends where the server sends it', async () => {
	buy(CONTINUE);
	await vi.waitFor(() => expect(sent).toEqual(goneOn));
	expect(asked).toEqual(['/billing/restore']);
	expect(vi.mocked(capture).mock.calls).toEqual(purchased);
});

test.each([
	['failed', () => Response.json({}, { status: 502 })],
	['led to another page', followed]
])('a confirmation that %s is not one: it goes on once Pro is there', async (_name, answer) => {
	answers['/billing/restore'] = answer;
	let pro = false;
	answers['/api/v1/billing/me'] = () => Response.json({ isPremium: pro });
	buy(CONTINUE);

	const notice = document.getElementById('billing-error')!;
	await vi.waitFor(() => expect(notice.textContent).toContain('Payment went through.'));
	await look();
	await waiting();
	expect(asked).toEqual(['/billing/restore', '/api/v1/billing/me']);
	expect(sent).toEqual([]);
	expect(capture).not.toHaveBeenCalled();

	pro = true;
	await look();
	await vi.waitFor(() => expect(sent).toEqual(goneOn));
	expect(vi.mocked(capture).mock.calls).toEqual(purchased);
	expect(notice.hidden).toBe(true);
});

test('a purchase that is never confirmed is not counted, and does not go on', async () => {
	answers['/billing/restore'] = () => Response.json({}, { status: 502 });
	answers['/api/v1/billing/me'] = () => Response.json({ isPremium: false });
	buy(CONTINUE);
	for (let i = 0; i < 24; i += 1) await look();

	const error = document.getElementById('billing-error')!;
	await vi.waitFor(() => expect(error.textContent).toContain('subscription sync failed'));
	expect(asked).toHaveLength(25);
	expect(vi.getTimerCount()).toBe(0);
	expect(sent).toEqual([]);
	expect(capture).not.toHaveBeenCalled();
});

test('a page with nothing after it stays, and loads its figures again', async () => {
	answers['/billing/restore'] = () => Response.json({}, { status: 502 });
	buy();
	await look();
	await vi.waitFor(() => expect(refreshAll).toHaveBeenCalledTimes(1));
	expect(sent).toEqual([]);
});
