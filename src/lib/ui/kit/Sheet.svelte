<!-- A bottom sheet over a dimmed screen. Tap outside or the close button to dismiss. -->
<script lang="ts">
	import { fadeIn, fadeOut, slideDown, slideUp } from '../motion';
	import type { Snippet } from 'svelte';
	let {
		title,
		onclose,
		toolbar,
		children
	}: {
		title?: string;
		onclose: () => void;
		/** Stays pinned under the title while the body scrolls (tabs, filters). */
		toolbar?: Snippet;
		children: Snippet;
	} = $props();
</script>

<div class="scrim" role="presentation" onclick={onclose} in:fadeIn out:fadeOut></div>
<div class="sheet" role="dialog" in:slideUp out:slideDown aria-label={title}>
	<div class="grab"></div>
	{#if title}
		<header>
			<h2>{title}</h2>
			<button aria-label="Close" onclick={onclose}>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="#fff"
					stroke-width="2.6"
					stroke-linecap="round"
				>
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
	{/if}
	{#if toolbar}<div class="toolbar">{@render toolbar()}</div>{/if}
	<div class="body">{@render children()}</div>
</div>

<style>
	.scrim {
		position: fixed;
		inset: 0;
		background: rgba(8, 2, 12, 0.6);
		z-index: 50;
	}
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		max-width: 480px;
		max-height: 88dvh;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		border-radius: 24px 24px 0 0;
		background: #1e0a26;
		z-index: 51;
		color: #fff;
	}
	.grab {
		width: 44px;
		height: 5px;
		border-radius: 3px;
		background: rgba(255, 255, 255, 0.25);
		margin: 10px auto 4px;
		flex: none;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 4px 16px 8px;
	}
	h2 {
		margin: 0;
		font: 24px/1 var(--font-chunky);
		color: #ffcf4a;
		letter-spacing: 0.5px;
	}
	header button {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: rgba(255, 255, 255, 0.08);
	}
	header svg {
		width: 18px;
		height: 18px;
	}
	.toolbar {
		flex: none;
		padding: 0 16px 10px;
	}
	.body {
		overflow-y: auto;
		padding: 4px 16px calc(20px + env(safe-area-inset-bottom));
	}
</style>
