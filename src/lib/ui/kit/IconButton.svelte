<!-- The small square button in a page's top bar: back, menu, rules. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from './Icon.svelte';

	let {
		label,
		icon,
		stroke,
		href,
		onclick,
		children
	}: {
		label: string;
		icon?: IconName;
		stroke?: number;
		/** a link instead of a button */
		href?: string;
		onclick?: () => void;
		/** a drawing of its own instead of a line icon */
		children?: Snippet;
	} = $props();
</script>

{#snippet inside()}
	{#if children}{@render children()}{:else if icon}<Icon name={icon} {stroke} size={24} />{/if}
{/snippet}

{#if href}
	<a class="ib" {href} aria-label={label}>{@render inside()}</a>
{:else}
	<button class="ib" aria-label={label} {onclick}>{@render inside()}</button>
{/if}

<style>
	.ib {
		flex: none;
		width: 48px;
		height: 48px;
		border-radius: 15px;
		color: #fff;
		background: rgba(22, 8, 24, 0.8);
		display: grid;
		place-items: center;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.4);
	}
	.ib:active {
		transform: translateY(2px);
		box-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
	}
</style>
