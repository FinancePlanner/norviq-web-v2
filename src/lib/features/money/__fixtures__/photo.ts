// Receipt photos for the client specs: drawn on a canvas, never a real receipt.

export async function photo(width = 40, height = 20): Promise<File> {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
	const blob = await new Promise<Blob | null>((resolve) => {
		canvas.toBlob(resolve, 'image/png');
	});
	if (!blob) throw new Error('the canvas gave no image');
	return new File([blob], 'receipt.png', { type: 'image/png' });
}

/** Picks `file` in a file input, as the user does: the page's only one, unless given. */
export function pickPhoto(
	file: File,
	input = document.querySelector<HTMLInputElement>('input[type="file"]')
) {
	if (!input) throw new Error('no file input');
	const picked = new DataTransfer();
	picked.items.add(file);
	input.files = picked.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}
