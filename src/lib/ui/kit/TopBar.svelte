<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconButton from './IconButton.svelte';

	let { title, children }: { title: string; children?: Snippet } = $props();
</script>

<header>
	<IconButton href="/" label="Back" icon="back" stroke={2.6} />
	<h1>{title}</h1>
	{@render children?.()}
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
	}
	h1 {
		margin: 0;
		font: 30px var(--font-chunky);
		color: #ffcf4a;
		letter-spacing: 1px;
		text-shadow: 0 3px 0 #a8650a;
	}
</style>
