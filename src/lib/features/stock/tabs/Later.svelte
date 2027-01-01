<script lang="ts" generics="T extends { trouble: Trouble }">
	// A part of a tab that is streamed: its place is held until it is here.
	import { tick, type Snippet } from 'svelte';
	import { t } from '#lib/i18n/context.svelte.js';
	import ChartPlaceholder from '#lib/components/norviq/ChartPlaceholder.svelte';
	import type { Trouble } from '../detail.js';
	import { around, setLater, tell, type Asked } from './again.svelte.js';
	import TroubleNote from './TroubleNote.svelte';

	let {
		from,
		of,
		children
	}: {
		from: Promise<T> | T;
		/** The stock. The part of the same one stays while it loads again. */
		of: string;
		children: Snippet<[T]>;
	} = $props();

	/** How long the browser waits, in ms: the server gives up after 30 s and says so. */
	const LIMIT = 35_000;

	const asked: Asked = {};
	setLater(asked);

	/** `value` is null when nothing came. */
	let arrived = $state.raw<{ from: unknown; of: string; value: T | null }>();
	function arrive(answer: NonNullable<typeof arrived>) {
		// That of the stock before can come after that of this one, or with the page gone.
		if (answer.from !== from || !box) return;
		if (!shown) room = box.offsetHeight;
		arrived = answer;
		// A link in the address is followed when the whole page is here.
		if (document.readyState === 'complete') void tick().then(release);
		else window.addEventListener('load', () => setTimeout(release), { once: true });
		// That it is here is only told to who asked again; that it failed, to everyone.
		const place = asked.place?.() ? asked.place : answer.value?.trouble !== '' && around(box);
		if (place) void tell(place);
		asked.place = undefined;
	}
	$effect(() => {
		if (!(from instanceof Promise)) return;
		const answer = { from, of, value: null };
		from.then(
			(value) => arrive({ ...answer, value }),
			() => arrive(answer)
		);
		const timer = setTimeout(() => {
			if (arrived?.from !== answer.from) arrive(answer);
		}, LIMIT);
		return () => clearTimeout(timer);
	});
	const shown = $derived.by(() => {
		if (!(from instanceof Promise)) return { value: from };
		if (!arrived || arrived.of !== of) return null;
		// What failed makes room: it is being asked for again.
		return arrived.from === from || arrived.value?.trouble === '' ? arrived : null;
	});

	// While the part is on its way it has the room that a link to it needs below its
	// name. What that leaves empty goes when it is here, but only as far as the page does
	// not end above the reader's place: the rest when they scroll up.
	let box = $state<HTMLElement>();
	let content = $state<HTMLElement>();
	/** The room still held once it is here, in px. */
	let room = $state(0);
	function release() {
		if (room === 0 || !shown || !box || !content) return;
		const empty = box.offsetHeight - content.offsetHeight;
		const scroller = scrollerOf(box);
		// Less than nothing while it bounces at its end.
		const below = Math.max(0, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
		// At its top, a page can end anywhere.
		room = empty <= below || scroller.scrollTop <= 0 ? 0 : room - Math.floor(below);
	}
	function scrollerOf(element: HTMLElement): Element {
		for (let up = element.parentElement; up && up !== document.body; up = up.parentElement)
			if (/auto|scroll/.test(getComputedStyle(up).overflowY)) return up;
		return document.scrollingElement!;
	}
	$effect(() => {
		if (room === 0) return;
		// It does not bubble: this hears that of every scroller.
		const options = { capture: true, passive: true };
		document.addEventListener('scroll', release, options);
		return () => document.removeEventListener('scroll', release, options);
	});
</script>

<div bind:this={box} style:min-height={shown ? `${room}px` : '70svh'}>
	<div bind:this={content}>
		{#if !shown}
			<span class="sr-only">{t('Loading…')}</span>
			<ChartPlaceholder />
		{:else if shown.value}
			{@render children(shown.value)}
		{:else}
			<TroubleNote trouble="failed" />
		{/if}
	</div>
</div>
