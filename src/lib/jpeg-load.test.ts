import { expect, it, vi } from 'vitest';
import { ImageUnreadable, prepareChatImage } from './features/dashboard/assistant/images.js';
import { PhotoUnreadable, preparePhoto } from './features/money/receipt-photo.js';

// The JPEG code is loaded when a photo is picked, so a lost connection can stop it.
// images.js, imported above, holds the real module; the import() in each function gets this one.
vi.doMock('#lib/jpeg.js', () => {
	throw new Error('Failed to fetch dynamically imported module');
});

const picked = new File(['x'], 'photo.png', { type: 'image/png' });

it('a chat image asks to try again when the JPEG code does not load', async () => {
	const refused = prepareChatImage(picked);
	await expect(refused).rejects.toThrow(ImageUnreadable);
	await expect(refused).rejects.toThrow("Couldn't open that image. Try again.");
});

it('a receipt photo fails when the JPEG code does not load, instead of going out as it is', async () => {
	// Not PhotoUnreadable: the scan then says "Couldn’t scan that photo. Try again or enter manually."
	await expect(preparePhoto(picked)).rejects.not.toBeInstanceOf(PhotoUnreadable);
});
