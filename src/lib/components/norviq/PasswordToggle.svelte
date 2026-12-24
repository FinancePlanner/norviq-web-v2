<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';

	// components.PasswordToggle — the raw Show/Hide overlay glyph for a password
	// Field (deliberately not a button role). Pair it with the Field's type:
	//   <div class="relative"><Field type={visible ? 'text' : 'password'} … /><PasswordToggle bind:visible /></div>
	let { visible = $bindable(false) }: { visible?: boolean } = $props();
</script>

<button
	type="button"
	class="absolute right-3 bottom-0 h-9 text-sm font-medium text-muted-foreground hover:opacity-100"
	onclick={() => (visible = !visible)}
	aria-label={visible ? t('Hide password') : t('Show password')}
	>{visible ? t('Hide') : t('Show')}</button
>
