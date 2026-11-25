<!--
	The bar stuck to the bottom of a page for its main buttons. The page
	scrolls under it and fades out just above it, edge to edge.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="bottom">{@render children()}</div>

<style>
	.bottom {
		position: sticky;
		bottom: 0;
		margin-top: auto;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 12px;
		padding: 14px 0 calc(16px + env(safe-area-inset-bottom));
		isolation: isolate;
	}
	.bottom::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: 100vw;
		transform: translateX(-50%);
		background: linear-gradient(180deg, rgba(30, 8, 48, 0), rgba(30, 8, 48, 0.92) 26px);
		z-index: -1;
		pointer-events: none;
	}
</style>
