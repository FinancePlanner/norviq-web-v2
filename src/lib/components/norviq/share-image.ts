// Sharing a rendered PNG card: the OS share sheet with the file where the
// browser can share files, else a download. ShareBar's card button and the
// stock page's Cadence tab both use it.

export type ShareImageResult = 'shared' | 'dismissed' | 'downloaded' | 'failed';

export async function shareImage(opts: {
	url: string;
	fileName: string;
	/** The text shared beside the file. */
	text?: string;
}): Promise<ShareImageResult> {
	let blob: Blob;
	try {
		const response = await fetch(opts.url);
		// A signed-out request is redirected to the login page, which is a 200:
		// only a PNG counts.
		const type = response.headers.get('content-type') ?? '';
		if (!response.ok || !type.startsWith('image/png')) return 'failed';
		blob = await response.blob();
	} catch {
		return 'failed';
	}
	const file = new File([blob], opts.fileName, { type: 'image/png' });
	if (navigator.canShare && navigator.canShare({ files: [file] })) {
		try {
			await navigator.share({ files: [file], text: opts.text });
			return 'shared';
		} catch (error) {
			if (error instanceof Error && error.name === 'AbortError') return 'dismissed';
		}
	}
	const objectURL = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = objectURL;
	link.download = opts.fileName;
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
	return 'downloaded';
}
