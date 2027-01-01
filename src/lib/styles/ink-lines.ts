/**
 * Lines in the full colour of the text beside them: a border class without a
 * colour falls back to `currentColor`. A field is left out, since its edge is
 * what shows it.
 */
export function inkLines(root: Element | Document = document): string[] {
	const found: string[] = [];
	for (const el of root.querySelectorAll<HTMLElement>('*')) {
		if (!el.getBoundingClientRect().width || el.closest('svg, input, select, textarea')) continue;
		const style = getComputedStyle(el);
		const drawn = (['top', 'right', 'bottom', 'left'] as const).filter(
			(side) =>
				Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
				!/none|hidden/.test(style.getPropertyValue(`border-${side}-style`)) &&
				style.getPropertyValue(`border-${side}-color`) === style.color
		);
		if (drawn.length > 0)
			found.push(`${el.tagName} ${el.className} "${el.textContent?.trim().slice(0, 30)}"`);
	}
	return found;
}
