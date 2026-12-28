// What a receipt photo goes through in the browser. The QR code is read here,
// for free, and only a photo without one is prepared for upload.

/** The upload route's and the backend's ceiling. */
export const MAX_RECEIPT_PHOTO_BYTES = 8 << 20;
/** The reader's own working size: more pixels cost upload time and read no better. */
const MAX_EDGE = 1568;

interface BarcodeDetectorLike {
	detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

/** A photo that can be neither opened here nor sent as it is. The message is for the user. */
export class PhotoUnreadable extends Error {}

/** A QR reader, or null in a browser without BarcodeDetector. */
export function qrDetector(): BarcodeDetectorLike | null {
	const { BarcodeDetector } = globalThis as { BarcodeDetector?: BarcodeDetectorCtor };
	return BarcodeDetector ? new BarcodeDetector({ formats: ['qr_code'] }) : null;
}

/** The text of a QR code in the photo; null without one, or when the browser cannot look. */
export async function readPhotoQR(file: File): Promise<string | null> {
	try {
		const detector = qrDetector();
		if (!detector) return null;
		// Full size: a receipt's code is small in the frame.
		const bitmap = await createImageBitmap(file);
		try {
			return (await detector.detect(bitmap))[0]?.rawValue || null;
		} finally {
			bitmap.close();
		}
	} catch {
		return null;
	}
}

// Like the assistant's prepareChatImage, which is in the shell's chunk: importing
// it from here would split that chunk and add to every signed-in page.
async function toJPEG(file: File): Promise<File | null> {
	const bitmap = await createImageBitmap(file);
	try {
		const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const ctx = canvas.getContext('2d');
		if (!ctx) return null;
		// A transparent PNG would turn black as JPEG.
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, 'image/jpeg', 0.8);
		});
		const name = (file.name || 'receipt').replace(/\.[^.]+$/, '') + '.jpg';
		return blob && new File([blob], name, { type: 'image/jpeg' });
	} finally {
		bitmap.close();
	}
}

/**
 * The photo as a JPEG with a long edge of at most 1568 px. One this browser
 * cannot open (HEIC in Chrome) goes as it is, with its own name and type, while
 * it fits the upload limit; otherwise throws PhotoUnreadable.
 */
export async function preparePhoto(file: File): Promise<File> {
	const jpeg = await toJPEG(file).catch(() => null);
	if (jpeg) return jpeg;
	if (file.size <= MAX_RECEIPT_PHOTO_BYTES) return file;
	throw new PhotoUnreadable(
		'This browser can’t open that photo, and it is over 8 MB. Choose a JPEG or PNG.'
	);
}
