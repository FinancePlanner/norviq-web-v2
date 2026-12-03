<script lang="ts">
	// Rail: scheduled releases and earnings, in Lisbon time.
	import type { CatalystVM } from './types.js';

	let {
		title,
		date,
		zone,
		rows
	}: {
		title: string;
		/** The one date every row falls on; '' when the rows carry their own. */
		date: string;
		/** "(Lisbon time)": the zone every time is shown in. */
		zone: string;
		rows: CatalystVM[];
	} = $props();
</script>

<section aria-labelledby="mi-catalysts-title">
	<h2 id="mi-catalysts-title" class="mi-section-title">
		{title}{' '}<span class="mi-section-note">{date ? `${date} ${zone}` : zone}</span>
	</h2>
	<ul class="mi-catalysts" role="list">
		{#each rows as row, i (i)}
			<li>
				<span class="mi-catalyst__when"
					>{row.date ? row.date + ' · ' : ''}{row.time || row.note}</span
				>
				<span>{row.title}</span>
			</li>
		{/each}
	</ul>
</section>
