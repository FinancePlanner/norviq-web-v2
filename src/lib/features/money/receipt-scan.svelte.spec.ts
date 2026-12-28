import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { photo, pickPhoto } from './__fixtures__/photo.js';
import ReceiptScanControls from './ReceiptScanControls.svelte';
import { preparePhoto, readPhotoQR } from './receipt-photo.js';
import { ReceiptScan, type ReceiptScanOptions } from './receipt-scan.svelte.js';
import { ExpenseFields } from './expenses/expense-fields.svelte.js';

const app = vi.hoisted(() => {
	const data: Record<string, unknown> = {};
	return { page: { url: new URL('http://localhost/markets'), data } };
});
vi.mock('$app/state', () => app);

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

/** Bytes no browser can decode, as HEIC is to Chrome. */
const heic = (size: number) =>
	new File([new Uint8Array(size)], 'IMG_0001.HEIC', { type: 'image/heic' });

/** A scan on its own, with the file input it listens to. */
function scanner() {
	const onDraft = vi.fn<ReceiptScanOptions['onDraft']>();
	const scan = new ReceiptScan({ onDraft });
	const input = document.createElement('input');
	input.type = 'file';
	input.addEventListener('change', (e) => void scan.submitPhoto(e));
	return { onDraft, scan, pick: (file: File) => pickPhoto(file, input) };
}

/** The buttons and messages of the two forms. */
function mountControls() {
	const fields = new ExpenseFields({ pillar: 'fundamentals' });
	render(ReceiptScanControls, { props: { fields, context: () => ({ currency: 'EUR' }) } });
	return fields;
}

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
		const fields = mountControls();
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
		await new Promise((resolve) => {
			setTimeout(resolve, 20);
		});
		expect(onDraft).not.toHaveBeenCalled();
	});
});

describe('a photo this browser cannot open', () => {
	it('goes as it is, with its own name and type, up to 8 MB', async () => {
		const file = heic(8 << 20);
		expect(await preparePhoto(file)).toBe(file);
	});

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

describe('readPhotoQR', () => {
	it('is null without BarcodeDetector', async () => {
		qrCodes(null);
		expect(await readPhotoQR(await photo())).toBeNull();
	});
});

describe('the camera', () => {
	it('fills in the form from a QR code, and closes', async () => {
		film();
		qrCodes(['A:123456789*O:12.30']);
		stubFetch({ '/expenses/receipt/parse-qr': read });
		const fields = mountControls();
		await page.getByRole('button', { name: 'Scan receipt QR' }).click();
		await expect.poll(() => fields.amount).toBe('12.30');
		expect(document.querySelector('video')).toBeNull();
	});

	it('sends a code that is not a receipt’s once, and keeps looking', async () => {
		film();
		qrCodes(['https://example.com']);
		const f = stubFetch({ '/expenses/receipt/parse-qr': () => read({ recognized: false }) });
		mountControls();
		await page.getByRole('button', { name: 'Scan receipt QR' }).click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('That QR code isn’t a recognized receipt.');
		await new Promise((resolve) => {
			setTimeout(resolve, 100);
		});
		expect(f).toHaveBeenCalledOnce();
		expect(document.querySelector('video')).not.toBeNull();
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
		await page.getByRole('button', { name: 'Scan receipt QR' }).click();
		await page.getByRole('button', { name: 'Cancel scan' }).click();
		allow();
		await expect.poll(() => stop.mock.calls.length).toBe(1);
	});

	it('says when it cannot be used', async () => {
		vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(new Error('denied'));
		mountControls();
		await page.getByRole('button', { name: 'Scan receipt QR' }).click();
		await expect.element(page.getByRole('alert')).toHaveTextContent('Couldn’t access the camera.');
	});
});
