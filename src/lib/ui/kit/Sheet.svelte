<script lang="ts">
	import { fadeIn, fadeOut, slideDown, slideUp } from '../motion';
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	let {
		title,
		label,
		onclose,
		toolbar,
		children
	}: {
		title?: string;
		/** names a sheet that has no title */
		label?: string;
		onclose: () => void;
		toolbar?: Snippet;
		children: Snippet;
	} = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="scrim" role="presentation" onclick={onclose} in:fadeIn out:fadeOut></div>
<div class="sheet" role="dialog" in:slideUp out:slideDown aria-label={title ?? label}>
	<div class="grab"></div>
	{#if title}
		<header>
			<h2>{title}</h2>
			<button aria-label="Close" onclick={onclose}>
				<Icon name="close" size={18} stroke={2.6} />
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
		max-width: var(--sheet);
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
	.toolbar {
		flex: none;
		padding: 0 16px 10px;
	}
	.body {
		overflow-y: auto;
		padding: 4px 16px calc(20px + env(safe-area-inset-bottom));
	}
</style>
