// Sharing a rendered PNG card: the OS share sheet with the file where the
// browser can share files, else a download. ShareBar's card button and the
// stock page's Cadence tab both use it.

export type ShareImageResult = 'shared' | 'dismissed' | 'downloaded' | 'failed';

/** The PNG at url as a file, or null when there is none. */
export async function fetchImage(
	url: string,
	fileName: string,
	signal?: AbortSignal
): Promise<File | null> {
	try {
		const response = await (signal ? fetch(url, { signal }) : fetch(url));
		// A signed-out request is redirected to the login page, which is a 200:
		// only a PNG counts.
		const type = response.headers.get('content-type') ?? '';
		if (!response.ok || !type.startsWith('image/png')) return null;
		return new File([await response.blob()], fileName, { type: 'image/png' });
	} catch {
		return null;
	}
}

export function downloadFile(file: File): void {
	const objectURL = URL.createObjectURL(file);
	const link = document.createElement('a');
	link.href = objectURL;
	link.download = file.name;
	document.body.appendChild(link);
	link.click();
	link.remove();
	// Safari may ask first, and reads the URL only after the answer.
	setTimeout(() => URL.revokeObjectURL(objectURL), 40_000);
}

/** Puts a PNG on the clipboard; false where the browser does not allow it. */
export async function copyImage(file: File): Promise<boolean> {
	try {
		await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
		return true;
	} catch {
		return false;
	}
}

/** Whether the browser's own share sheet takes this file. */
export const canShareFile = (file: File) => !!navigator.canShare?.({ files: [file] });

/**
 * Shares file, or downloads it where files cannot be shared. Browsers open the
 * share sheet only for a few seconds after a tap: with `hold`, a file that came
 * later than that is 'late', for the caller to share on the next tap.
 */
export async function shareFile(
	file: File,
	text?: string,
	hold = false
): Promise<ShareImageResult | 'late'> {
	const data = { files: [file], text };
	if (navigator.canShare?.({ files: data.files })) {
		try {
			await navigator.share(data);
			return 'shared';
		} catch (error) {
			const name = error instanceof Error ? error.name : '';
			if (name === 'AbortError') return 'dismissed';
			if (hold && name === 'NotAllowedError') return 'late';
		}
	}
	downloadFile(file);
	return 'downloaded';
}

export async function shareImage(opts: {
	url: string;
	fileName: string;
	/** The text shared beside the file. */
	text?: string;
}): Promise<ShareImageResult> {
	const file = await fetchImage(opts.url, opts.fileName);
	if (!file) return 'failed';
	return (await shareFile(file, opts.text)) as ShareImageResult;
}
