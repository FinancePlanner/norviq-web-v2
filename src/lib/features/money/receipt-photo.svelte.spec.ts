import { afterEach, describe, expect, it, vi } from 'vitest';
import { heic, photo } from './__fixtures__/photo.js';
import { PhotoUnreadable, preparePhoto, readPhotoQR } from './receipt-photo.js';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('preparePhoto', () => {
	it('makes a JPEG with a long edge of at most 1568 px', async () => {
		const image = await preparePhoto(await photo(2000, 1000));
		expect([image.name, image.type]).toEqual(['receipt.jpg', 'image/jpeg']);
		const { width, height } = await createImageBitmap(image);
		expect([width, height]).toEqual([1568, 784]);
	});

	it('returns a photo this browser cannot open as it is, up to 8 MB', async () => {
		const file = heic(8 << 20);
		expect(await preparePhoto(file)).toBe(file);
	});

	it('refuses one it cannot open over 8 MB', async () => {
		await expect(preparePhoto(heic((8 << 20) + 1))).rejects.toThrow(PhotoUnreadable);
	});
});

describe('readPhotoQR', () => {
	const detector = (detect: () => Promise<{ rawValue: string }[]>) => {
		vi.stubGlobal(
			'BarcodeDetector',
			class {
				detect = detect;
			}
		);
	};

	it('returns the code’s text, or null without a code', async () => {
		detector(() => Promise.resolve([{ rawValue: 'A:123456789*O:12.30' }]));
		expect(await readPhotoQR(await photo())).toBe('A:123456789*O:12.30');
		detector(() => Promise.resolve([]));
		expect(await readPhotoQR(await photo())).toBeNull();
	});

	it('is null without BarcodeDetector, and when it fails', async () => {
		vi.stubGlobal('BarcodeDetector', undefined);
		expect(await readPhotoQR(await photo())).toBeNull();
		detector(() => Promise.reject(new Error('busy')));
		expect(await readPhotoQR(await photo())).toBeNull();
	});
});
