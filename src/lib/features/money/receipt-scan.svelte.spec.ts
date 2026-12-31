import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { heic, photo, pickPhoto } from './__fixtures__/photo.js';
import type { ReceiptContext } from './receipt-fill.js';
import ReceiptScanControls from './ReceiptScanControls.svelte';
import { ReceiptScan } from './receipt-scan.svelte.js';
import { ExpenseFields } from './expenses/expense-fields.svelte.js';
import type { ReceiptDraft, ReceiptSuggestion } from './expenses/types.js';

const app = vi.hoisted(() => {
	const data: Record<string, unknown> = {};
	return { page: { url: new URL('http://localhost/markets'), data } };
});
vi.mock('$app/state', () => app);
const nav = vi.hoisted(() => ({ refreshAll: vi.fn<() => Promise<void>>(() => Promise.resolve()) }));
vi.mock('$app/navigation', () => nav);
const month = vi.hoisted(() => ({ context: (): unknown => ({ budget: null }) }));
vi.mock('./month-budget.js', () => ({
	lookUpMonthBudget: async () => ((await month.context()) as ReceiptContext).budget
}));

const draft = { source: 'qr', total: 12.3, currency: 'EUR' };
const suggestion = { pillar: 'fun', basis: 'history' };
const read = (body: unknown = { recognized: true, draft, suggestion }) => Response.json(body);

/** What the QR reader finds; null is a browser without BarcodeDetector. */
function qrCodes(codes: string[] | null) {
	class Detector {
		detect = () => Promise.resolve((codes ?? []).map((rawValue) => ({ rawValue })));
	}
	vi.stubGlobal('BarcodeDetector', codes ? Detector : undefined);
}

function stubFetch(answers: Record<string, () => Response | Promise<Response>>) {
	const f = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
		const answer = answers[url];
		if (!answer) throw new Error(`unexpected request to ${url}`);
		return answer();
	});
	vi.stubGlobal('fetch', f);
	return f;
}

/** A scan on its own, with the file input it listens to. */
function scanner() {
	const onDraft = vi.fn<(draft: ReceiptDraft, suggestion?: ReceiptSuggestion) => void>();
	const scan = new ReceiptScan({
		onDraft: (receipt, suggested) => onDraft(receipt, suggested)
	});
	const input = document.createElement('input');
	input.type = 'file';
	input.addEventListener('change', (e) => void scan.submitPhoto(e));
	return { onDraft, scan, pick: (file: File) => pickPhoto(file, input) };
}

/** The buttons and messages of the two forms. */
function mountControls(
	context: () => ReceiptContext | Promise<ReceiptContext> = () => budgetIn('EUR')
) {
	month.context = context;
	const fields = new ExpenseFields({ pillar: 'fundamentals' });
	const { unmount } = render(ReceiptScanControls, {
		props: { fields, amountID: 'amount' }
	});
	return { fields, unmount };
}

const budgetIn = (currency: string | null): ReceiptContext => ({
	budget: { month: '2026-12', currency }
});

/** A currency lookup for each scan, answered by the test. */
function lookups() {
	const pending: PromiseWithResolvers<ReceiptContext>[] = [];
	const context = () => {
		const lookup = Promise.withResolvers<ReceiptContext>();
		pending.push(lookup);
		return lookup.promise;
	};
	return { pending, context };
}

const wait = (ms: number) =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
const openCamera = () => page.getByRole('button', { name: 'Scan receipt QR' }).click();

/** A camera whose stream plays at once; the stubbed reader decides what it sees. */
function film() {
	vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(() =>
		Promise.resolve(new MediaStream())
	);
	vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
}

function uploaded(f: ReturnType<typeof stubFetch>): File {
	const body = f.mock.calls[0][1]?.body;
	const image = body instanceof FormData ? body.get('image') : null;
	if (!(image instanceof File)) throw new Error('no image uploaded');
	return image;
}

beforeEach(() => {
	app.page.data = { locale: 'en', features: { receipt_scan: true }, billingUnknown: false };
	qrCodes([]);
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('a receipt photo', () => {
	it('with a QR code is read from the code alone, and never uploaded', async () => {
		app.page.data.features = {};
		qrCodes(['A:123456789*O:12.30']);
		const f = stubFetch({ '/expenses/receipt/parse-qr': read });
		const { onDraft, pick } = scanner();
		pick(await photo());
		await expect.poll(() => onDraft.mock.calls).toEqual([[draft, suggestion]]);
		expect(f.mock.calls.map(([url, init]) => [url, init?.body])).toEqual([
			['/expenses/receipt/parse-qr', '{"payload":"A:123456789*O:12.30"}']
		]);
	});

	it('without one goes to the AI reader as a smaller JPEG', async () => {
		const f = stubFetch({ '/expenses/receipt/ocr': read });
		const { onDraft, pick } = scanner();
		pick(await photo(2000, 1000));
		await expect.poll(() => onDraft.mock.calls).toEqual([[draft, suggestion]]);
		expect(f).toHaveBeenCalledOnce();
		const image = uploaded(f);
		expect(image.type).toBe('image/jpeg');
		const { width, height } = await createImageBitmap(image);
		expect([width, height]).toEqual([1568, 784]);
	});

	it('works with a backend that sends no suggestion', async () => {
		stubFetch({ '/expenses/receipt/ocr': () => read({ recognized: true, draft }) });
		const { onDraft, pick } = scanner();
		pick(await photo());
		await expect.poll(() => onDraft.mock.calls).toEqual([[draft, undefined]]);
	});

	it('takes the AI route when its QR code is not a receipt’s', async () => {
		qrCodes(['https://example.com']);
		const f = stubFetch({
			'/expenses/receipt/parse-qr': () => read({ recognized: false }),
			'/expenses/receipt/ocr': read
		});
		const { onDraft, pick } = scanner();
		pick(await photo());
		await expect.poll(() => onDraft.mock.calls).toEqual([[draft, suggestion]]);
		expect(f.mock.calls.map(([url]) => url)).toEqual([
			'/expenses/receipt/parse-qr',
			'/expenses/receipt/ocr'
		]);
	});

	it('is not uploaded for a member without Pro', async () => {
		app.page.data.features = {};
		const f = stubFetch({});
		const { fields } = mountControls();
		pickPhoto(await photo());
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Reading photos is a Pro feature. QR codes are free.');
		await expect
			.element(page.getByRole('link', { name: 'See plans' }))
			.toHaveAttribute('href', '/settings/subscription');
		expect(f).not.toHaveBeenCalled();
		expect(fields.receipt).toBeNull();
	});

	it('does not offer QR codes for free in a browser that cannot read them', async () => {
		app.page.data.features = {};
		qrCodes(null);
		mountControls();
		pickPhoto(await photo());
		const alert = page.getByRole('alert');
		await expect.element(alert).toHaveTextContent('Reading photos is a Pro feature. See plans');
	});

	it('leaves the answer to the server while billing is unknown', async () => {
		app.page.data = { locale: 'en', features: {}, billingUnknown: true };
		const f = stubFetch({
			'/expenses/receipt/ocr': () => Response.json({ message: 'x' }, { status: 402 })
		});
		mountControls();
		pickPhoto(await photo());
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Reading photos is a Pro feature. QR codes are free.');
		expect(f).toHaveBeenCalledOnce();
	});

	it('says when it could not be read, and when the reader is down', async () => {
		let answer = () => read({ recognized: false });
		stubFetch({ '/expenses/receipt/ocr': () => answer() });
		mountControls();
		pickPhoto(await photo());
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Couldn’t read that receipt photo. Try another or enter manually.');
		answer = () => new Response('down', { status: 502 });
		pickPhoto(await photo());
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Couldn’t scan that photo. Try again or enter manually.');
	});

	it('is dropped when the scan is stopped before the answer', async () => {
		let answer = (_: Response) => {};
		const f = stubFetch({
			'/expenses/receipt/ocr': () =>
				new Promise((resolve) => {
					answer = resolve;
				})
		});
		const { onDraft, scan, pick } = scanner();
		pick(await photo());
		await expect.poll(() => f.mock.calls.length).toBe(1);
		scan.stop();
		answer(read());
		await wait(20);
		expect(onDraft).not.toHaveBeenCalled();
	});
});

describe('a photo this browser cannot open', () => {
	it('is refused over 8 MB, with a reason', async () => {
		const f = stubFetch({});
		mountControls();
		pickPhoto(heic((8 << 20) + 1));
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('This browser can’t open that photo, and it is over 8 MB.');
		expect(f).not.toHaveBeenCalled();
	});
});

describe('the camera', () => {
	it('fills in the form from a QR code, and closes', async () => {
		film();
		qrCodes(['A:123456789*O:12.30']);
		stubFetch({ '/expenses/receipt/parse-qr': read });
		const { fields } = mountControls();
		await openCamera();
		await expect.poll(() => fields.amount).toBe('12.30');
		expect(document.querySelector('video')).toBeNull();
	});

	it('sends a code that is not a receipt’s once, and keeps looking', async () => {
		film();
		qrCodes(['https://example.com']);
		const f = stubFetch({ '/expenses/receipt/parse-qr': () => read({ recognized: false }) });
		mountControls();
		await openCamera();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('That QR code isn’t a recognized receipt.');
		await wait(100);
		expect(f).toHaveBeenCalledOnce();
		expect(document.querySelector('video')).not.toBeNull();
	});

	it('waits 2 seconds before it sends a code again whose reading failed', async () => {
		film();
		qrCodes(['A:123456789*O:12.30']);
		const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
		let answer = () => new Response('busy', { status: 429 });
		const f = stubFetch({ '/expenses/receipt/parse-qr': () => answer() });
		const { fields } = mountControls();
		await openCamera();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Couldn’t read that receipt. Try again or enter manually.');
		now.mockReturnValue(1_001_900);
		await wait(100);
		expect(f).toHaveBeenCalledOnce();

		answer = read;
		now.mockReturnValue(1_002_000);
		await expect.poll(() => fields.amount).toBe('12.30');
		expect(f).toHaveBeenCalledTimes(2);
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('is released when the scan is cancelled while permission is asked', async () => {
		const stop = vi.fn<() => void>();
		let allow = () => {};
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockImplementation(
			() =>
				new Promise((resolve) => {
					allow = () => resolve({ getTracks: () => [{ stop }] } as unknown as MediaStream);
				})
		);
		mountControls();
		await openCamera();
		await page.getByRole('button', { name: 'Cancel scan' }).click();
		allow();
		await expect.poll(() => stop.mock.calls.length).toBe(1);
	});

	it('says when it cannot be used', async () => {
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(new Error('denied'));
		mountControls();
		await openCamera();
		await expect.element(page.getByRole('alert')).toHaveTextContent('Couldn’t access the camera.');
	});
});

describe('while the budget’s currency is looked up', () => {
	beforeEach(() => {
		film();
		qrCodes(['A:123456789*O:12.30']);
		stubFetch({
			'/expenses/receipt/parse-qr': () =>
				read({ recognized: true, draft: { ...draft, merchant: 'Example Market' } })
		});
	});

	it('a camera scan stays busy, and keeps what is typed meanwhile', async () => {
		const { pending, context } = lookups();
		const { fields } = mountControls(context);
		await openCamera();
		await expect.poll(() => pending.length).toBe(1);
		await expect.element(page.getByRole('status')).toHaveTextContent('Reading…');
		await expect.element(page.getByRole('button', { name: 'Scan receipt photo' })).toBeDisabled();
		expect(document.querySelector('video')).toBeNull();

		fields.title = 'Lunch';
		pending[0].resolve(budgetIn('EUR'));
		await expect.poll(() => fields.amount).toBe('12.30');
		expect(fields.title).toBe('Lunch');
		await expect.element(page.getByRole('button', { name: 'Scan receipt photo' })).toBeEnabled();
	});

	it('an answer for a form that is gone writes nothing', async () => {
		const { pending, context } = lookups();
		const { fields, unmount } = mountControls(context);
		await openCamera();
		await expect.poll(() => pending.length).toBe(1);
		await unmount();
		pending[0].resolve(budgetIn('EUR'));
		await wait(20);
		expect([fields.receipt, fields.title, fields.amount]).toEqual([null, '', '']);
	});

	it('an older answer does not win over a newer scan', async () => {
		const { pending, context } = lookups();
		const { fields } = mountControls(context);
		pickPhoto(await photo());
		await expect.poll(() => pending.length).toBe(1);
		pickPhoto(await photo());
		await expect.poll(() => pending.length).toBe(2);
		pending[1].resolve(budgetIn('EUR'));
		await expect.poll(() => fields.amount).toBe('12.30');
		pending[0].resolve(budgetIn('GBP'));
		await wait(20);
		expect([fields.amount, fields.amountNote]).toEqual(['12.30', '']);
	});

	it('an error is shown, and the scan is over', async () => {
		mountControls(() => Promise.reject(new Error('lookup')));
		await openCamera();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Couldn’t read that receipt. Try again or enter manually.');
		await expect.element(page.getByRole('button', { name: 'Scan receipt photo' })).toBeEnabled();
	});
});

describe('a receipt in another currency than a budget in USD', () => {
	let save: () => Response | Promise<Response>;
	let requests: ReturnType<typeof stubFetch>;
	let scanned: Record<string, unknown>;
	beforeEach(() => {
		nav.refreshAll.mockClear();
		qrCodes(['A:123456789*O:12.30']);
		save = () => new Response(null, { status: 204 });
		scanned = draft;
		requests = stubFetch({
			'/expenses/receipt/parse-qr': () => read({ recognized: true, draft: scanned }),
			'/expenses/budget-currency': () => save()
		});
	});

	const question = page.getByText('Is your budget in EUR?');
	const answer = (name: string) => page.getByRole('button', { name, exact: true }).click();
	const saved = () =>
		requests.mock.calls
			.filter(([url]) => url === '/expenses/budget-currency')
			.map(([, init]) => init?.body);

	async function asked() {
		const mounted = mountControls(() => budgetIn('USD'));
		pickPhoto(await photo());
		await expect.element(question).toBeVisible();
		await expect.element(page.getByText('Your budget amounts stay the same.')).toBeVisible();
		expect(mounted.fields.amount).toBe('');
		return mounted;
	}

	it('Yes changes the budget, fills in the total and reloads the page behind', async () => {
		const { fields } = await asked();
		fields.title = 'Lunch';
		await answer('Yes');
		await expect.poll(() => fields.amount).toBe('12.30');
		expect([fields.title, fields.amountNote]).toEqual(['Lunch', '']);
		expect(saved()).toEqual(['{"month":"2026-12","currency":"EUR"}']);
		expect(nav.refreshAll).toHaveBeenCalledOnce();
		await expect.element(question).not.toBeInTheDocument();
	});

	const same =
		'Your budget amounts stay the same. You can change this later in Budget, under Edit salary and pillar targets.';
	const mesma =
		'Os valores do seu orçamento mantêm-se iguais. Pode alterar isto mais tarde em «Orçamento», em «Editar salário e metas dos pilares».';
	it.each([
		['en', undefined, same],
		['en', '2027-05', `Yes changes your latest budget, for May 2027. ${same}`],
		['pt-PT', undefined, mesma],
		['pt-PT', '2027-05', `«Sim» altera o seu orçamento mais recente, de maio de 2027. ${mesma}`],
		[
			'pt-PT',
			'2027-02',
			`«Sim» altera o seu orçamento mais recente, de fevereiro de 2027. ${mesma}`
		]
	])('says what Yes does, in %s for %s', async (locale, latest, says) => {
		app.page.data.locale = locale;
		mountControls(() => ({ budget: { month: '2026-12', currency: 'USD', latest } }));
		pickPhoto(await photo());
		const group = page.getByRole('group');
		await expect.element(group).toHaveAccessibleDescription(says);
		await expect.element(group).toHaveTextContent(says);
		await group.getByRole('button').first().click();
		await expect.poll(saved).toEqual(['{"month":"2026-12","currency":"EUR"}']);
	});

	it('Yes keeps an amount that was typed first', async () => {
		const { fields } = await asked();
		fields.amount = '9.50';
		await answer('Yes');
		await expect.element(question).not.toBeInTheDocument();
		// It may have been typed in dollars.
		expect([fields.amount, fields.amountNote]).toEqual([
			'9.50',
			'This receipt is in EUR. Enter the amount in EUR.'
		]);
	});

	it('Yes says nothing about a typed amount that is the receipt’s total', async () => {
		const { fields } = await asked();
		fields.amount = 12.3;
		await answer('Yes');
		await expect.element(question).not.toBeInTheDocument();
		expect([fields.amount, fields.amountNote]).toEqual([12.3, '']);
	});

	it('No leaves the amount to the user, and changes nothing', async () => {
		const { fields } = await asked();
		await answer('No');
		await expect.element(question).not.toBeInTheDocument();
		expect([fields.amount, fields.amountNote]).toEqual([
			'',
			'This receipt is in EUR. Enter the amount in USD.'
		]);
		expect(saved()).toEqual([]);
		expect(nav.refreshAll).not.toHaveBeenCalled();
	});

	it('keeps asking when the budget could not be changed', async () => {
		save = () => new Response('down', { status: 502 });
		const { fields } = await asked();
		await answer('Yes');
		const failed = page.getByText('Couldn’t change your budget’s currency. Try again.');
		await expect.element(failed).toBeVisible();
		await expect.element(question).toBeVisible();
		expect(fields.amount).toBe('');
		expect(nav.refreshAll).not.toHaveBeenCalled();

		save = () => new Response(null, { status: 204 });
		await answer('Yes');
		await expect.poll(() => fields.amount).toBe('12.30');
		await expect.element(failed).not.toBeInTheDocument();
	});

	// The answer may have been lost after the budget was changed.
	it('names no budget currency when No follows a Yes that got no answer', async () => {
		save = () => Promise.reject(new Error('timed out'));
		const { fields } = await asked();
		await answer('Yes');
		await expect
			.element(page.getByText('Couldn’t change your budget’s currency. Try again.'))
			.toBeVisible();
		await answer('No');
		await expect.element(question).not.toBeInTheDocument();
		expect([fields.amount, fields.amountNote]).toEqual([
			'',
			'This receipt is in EUR. We couldn’t check your budget’s currency, so enter the amount yourself.'
		]);
	});

	it('names it again once another scan has looked it up', async () => {
		save = () => Promise.reject(new Error('timed out'));
		const { fields } = await asked();
		await answer('Yes');
		await expect
			.element(page.getByText('Couldn’t change your budget’s currency. Try again.'))
			.toBeVisible();
		const before = fields.budgetQuestion;
		pickPhoto(await photo());
		await expect.poll(() => fields.budgetQuestion !== before && !!fields.budgetQuestion).toBe(true);
		await expect.element(page.getByRole('button', { name: 'No', exact: true })).toBeEnabled();
		await answer('No');
		await expect.element(question).not.toBeInTheDocument();
		expect(fields.amountNote).toBe('This receipt is in EUR. Enter the amount in USD.');
	});

	// An expired session redirects to the login page, which answers 200.
	it('does not take a login page for a saved answer', async () => {
		save = () => new Response('<!doctype html><title>Log in</title>', { status: 200 });
		const { fields } = await asked();
		await answer('Yes');
		await expect
			.element(page.getByText('Couldn’t change your budget’s currency. Try again.'))
			.toBeVisible();
		expect(fields.amount).toBe('');
		expect(nav.refreshAll).not.toHaveBeenCalled();
	});

	it('gives up on an answer after 5 seconds, and can be asked again', async () => {
		const timer = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal);
		save = () =>
			new Promise((_, reject) => {
				const signal = requests.mock.lastCall?.[1]?.signal;
				signal?.addEventListener('abort', () => reject(new Error('timed out')));
			});
		const { fields } = await asked();
		await answer('Yes');
		await expect.poll(saved).toHaveLength(1);
		expect(timeout).toHaveBeenCalledWith(5000);
		timer.abort();
		await expect
			.element(page.getByText('Couldn’t change your budget’s currency. Try again.'))
			.toBeVisible();
		expect(fields.amount).toBe('');

		timeout.mockRestore();
		save = () => new Response(null, { status: 204 });
		await answer('Yes');
		await expect.poll(() => fields.amount).toBe('12.30');
	});

	it('takes one answer, and no other scan while it is saved', async () => {
		const pending = Promise.withResolvers<Response>();
		save = () => pending.promise;
		const { fields } = await asked();
		await answer('Yes');
		await expect.element(page.getByRole('button', { name: 'Scan receipt photo' })).toBeDisabled();
		// Playwright does not click an aria-disabled button; a user can.
		for (const name of ['No', 'Yes']) {
			const button = page.getByRole('button', { name, exact: true }).element();
			expect(button.ariaDisabled).toBe('true');
			(button as HTMLElement).click();
		}
		await wait(20);
		expect(saved()).toHaveLength(1);
		await expect.element(question).toBeVisible();
		pending.resolve(new Response(null, { status: 204 }));
		await expect.poll(() => fields.amount).toBe('12.30');
	});

	it('a new scan replaces the open question', async () => {
		const { fields } = await asked();
		scanned = { ...draft, currency: 'BRL', total: 7 };
		pickPhoto(await photo());
		await expect.element(page.getByText('Is your budget in BRL?')).toBeVisible();
		await expect.element(question).not.toBeInTheDocument();
		await answer('Yes');
		await expect.poll(() => fields.amount).toBe('7.00');
		expect(saved()).toEqual(['{"month":"2026-12","currency":"BRL"}']);
	});
});
