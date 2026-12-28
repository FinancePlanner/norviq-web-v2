// What a receipt photo goes through in the browser. The QR code is read here,
// for free, and only a photo without one is prepared for upload.

/** The upload route's and the backend's ceiling. */
export const MAX_RECEIPT_PHOTO_BYTES = 8 << 20;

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

/**
 * The photo as a JPEG with a long edge of at most 1568 px. One this browser
 * cannot open (HEIC in Chrome) goes as it is, with its own name and type, while
 * it fits the upload limit; otherwise throws PhotoUnreadable. Throws as well when
 * the code for it does not load: the photo is fine then, and trying again helps.
 */
export async function preparePhoto(file: File): Promise<File> {
	const { toJPEG } = await import('#lib/jpeg.js');
	const jpeg = await toJPEG(file).catch(() => null);
	if (jpeg) return jpeg;
	if (file.size <= MAX_RECEIPT_PHOTO_BYTES) return file;
	throw new PhotoUnreadable(
		'This browser can’t open that photo, and it is over 8 MB. Choose a JPEG or PNG.'
	);
}
