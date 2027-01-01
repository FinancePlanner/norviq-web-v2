import type { Attachment } from 'svelte/attachments';

/**
 * For a box that scrolls sideways, such as the one around a table. While its content is
 * wider than it is, the Tab key stops there, because Safari has no other way to scroll it
 * from the keyboard, and a screen reader hears `name`. While it all fits, neither.
 */
export function scrollRegion(name: string): Attachment<HTMLElement> {
	return (box) => {
		const attributes = { tabindex: '0', role: 'region', 'aria-label': name };
		const update = () => {
			const scrolls = box.scrollWidth > box.clientWidth;
			for (const [key, value] of Object.entries(attributes))
				if (scrolls) box.setAttribute(key, value);
				else box.removeAttribute(key);
		};
		const observer = new ResizeObserver(update);
		observer.observe(box);
		// Longer figures widen the content, not the box.
		for (const child of box.children) observer.observe(child);
		return () => observer.disconnect();
	};
}
