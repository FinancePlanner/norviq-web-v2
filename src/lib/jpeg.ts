// Turns a picked photo into a JPEG that is small enough to upload. Loaded with
// import() when a file is picked, by the assistant and by the receipt scan, so no
// page carries it.

/** The readers' own working size: more pixels cost upload time and read no better. */
const MAX_EDGE = 1568;

/** Fits (w, h) inside maxEdge on the long edge, keeping aspect. Never upscales. */
export function scaledSize(
	w: number,
	h: number,
	maxEdge: number = MAX_EDGE
): { width: number; height: number } {
	const longest = Math.max(w, h);
	if (longest <= maxEdge) return { width: w, height: h };
	const scale = maxEdge / longest;
	return {
		width: Math.max(1, Math.round(w * scale)),
		height: Math.max(1, Math.round(h * scale))
	};
}

/**
 * The image on white, scaled to MAX_EDGE, in the first of `qualities` that fits
 * `maxBytes`; null when none does. Rejects for a file the browser cannot decode
 * (HEIC in Chrome).
 */
export async function toJPEG(
	file: File,
	{ qualities = [0.8], maxBytes = Infinity }: { qualities?: number[]; maxBytes?: number } = {}
): Promise<File | null> {
	const bitmap = await createImageBitmap(file);
	try {
		const { width, height } = scaledSize(bitmap.width, bitmap.height);
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('no canvas');
		// Transparent PNGs would turn black as JPEG.
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, width, height);
		ctx.drawImage(bitmap, 0, 0, width, height);
		for (const quality of qualities) {
			const blob = await new Promise<Blob | null>((resolve) => {
				canvas.toBlob(resolve, 'image/jpeg', quality);
			});
			if (!blob) throw new Error('no JPEG');
			if (blob.size <= maxBytes) {
				const name = (file.name || 'image').replace(/\.[^.]+$/, '') + '.jpg';
				return new File([blob], name, { type: 'image/jpeg' });
			}
		}
		return null;
	} finally {
		bitmap.close();
	}
}
