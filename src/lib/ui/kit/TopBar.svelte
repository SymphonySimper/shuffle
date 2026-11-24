<!-- The top of a page you came to from home: a back button and the page's title in capitals. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	let {
		title,
		href = '/',
		children
	}: {
		title: string;
		/** Where back goes. */
		href?: string;
		/** Anything for the right-hand end. */
		children?: Snippet;
	} = $props();
</script>

<header>
	<a {href} class="back" aria-label="Back"><Icon name="back" stroke={2.6} /></a>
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
	.back {
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: 13px;
		color: #fff;
		background: rgba(22, 8, 24, 0.8);
		display: grid;
		place-items: center;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.4);
	}
	.back:active {
		transform: translateY(2px);
		box-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
	}
</style>
