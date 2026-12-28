import { describe, expect, it, vi } from 'vitest';
import { ImageUnreadable, prepareChatImage } from './features/dashboard/assistant/images.js';
import { toJPEG } from './jpeg.js';

async function png(width: number, height: number, colour?: string): Promise<File> {
	const canvas = new OffscreenCanvas(width, height);
	const ctx = canvas.getContext('2d')!;
	if (colour) {
		ctx.fillStyle = colour;
		ctx.fillRect(0, 0, width, height);
	}
	return new File([await canvas.convertToBlob()], 'plot.png', { type: 'image/png' });
}

describe('toJPEG', () => {
	it('fits the long edge into 1568 px and never enlarges', async () => {
		const size = async (file: File) => {
			const { width, height } = await createImageBitmap((await toJPEG(file))!);
			return [width, height];
		};
		expect(await size(await png(1000, 3136, 'red'))).toEqual([500, 1568]);
		expect(await size(await png(80, 60, 'red'))).toEqual([80, 60]);
	});

	it('puts a transparent image on white', async () => {
		const jpeg = (await toJPEG(await png(20, 20)))!;
		expect([jpeg.name, jpeg.type]).toEqual(['plot.jpg', 'image/jpeg']);
		const ctx = new OffscreenCanvas(20, 20).getContext('2d')!;
		ctx.drawImage(await createImageBitmap(jpeg), 0, 0);
		expect([...ctx.getImageData(5, 5, 1, 1).data]).toEqual([255, 255, 255, 255]);
	});

	it('lowers the quality until it fits, and is null when nothing fits', async () => {
		const file = await png(20, 20, 'red');
		const sizes = [900, 700, 300];
		const encode = vi
			.spyOn(HTMLCanvasElement.prototype, 'toBlob')
			.mockImplementation((done, _type, quality = 1) => {
				done(new Blob([new Uint8Array(sizes[[0.8, 0.7, 0.6].indexOf(quality)])]));
			});
		const opts = { qualities: [0.8, 0.7, 0.6] };
		expect((await toJPEG(file, { ...opts, maxBytes: 800 }))?.size).toBe(700);
		expect(await toJPEG(file, { ...opts, maxBytes: 100 })).toBeNull();
		encode.mockRestore();
	});

	it('rejects a file the browser cannot open', async () => {
		await expect(toJPEG(new File(['x'], 'a.heic'))).rejects.toThrow(/decoded/);
	});
});

describe('prepareChatImage', () => {
	it('keeps its messages for an unreadable and a too large image', async () => {
		await expect(prepareChatImage(new File(['x'], 'a.heic'))).rejects.toThrow(
			new ImageUnreadable("This image format can't be read. Try a PNG or JPEG.")
		);
		const encode = vi
			.spyOn(HTMLCanvasElement.prototype, 'toBlob')
			.mockImplementation((done) => done(new Blob([new Uint8Array((5 << 20) + 1)])));
		await expect(prepareChatImage(await png(20, 20, 'red'))).rejects.toThrow(
			new ImageUnreadable('That image is too large.')
		);
		expect(encode.mock.calls.map(([, , quality]) => quality)).toEqual([0.8, 0.7, 0.6, 0.5]);
		encode.mockRestore();
	});
});
