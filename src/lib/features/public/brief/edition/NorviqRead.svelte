<script lang="ts">
	// E. The Norviq read: the narrative's one-paragraph analysis, labelled as such.
	let { title, label, read }: { title: string; label: string; read: string } = $props();
</script>

<section class="mi-read" aria-labelledby="mi-read-title">
	<h2 id="mi-read-title" class="mi-section-title">
		{title}{' '}<span class="mi-section-note">{label}</span>
	</h2>
	<p>{read}</p>
</section>
