<script lang="ts">
	// groups.templ HomePage.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HomeView from '#lib/features/social/groups/HomeView.svelte';
	import GroupsMeta from '#lib/features/social/groups/GroupsMeta.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<GroupsMeta title={t('Groups - Norviq')} />
<HomeView
	groups={data.groups}
	invitations={data.invitations}
	canDiscover={data.canDiscover}
	notice={data.notice}
	error={tLabel(data.error)}
/>
