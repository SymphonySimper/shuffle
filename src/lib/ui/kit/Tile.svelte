<!-- One square in a menu sheet's grid: an icon over a short label. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from './Icon.svelte';

	let {
		icon,
		href,
		on = false,
		red = false,
		disabled = false,
		onclick,
		children
	}: {
		icon: IconName;
		/** a link instead of a button */
		href?: string;
		/** a toggle that is open */
		on?: boolean;
		/** leaving, signing out */
		red?: boolean;
		disabled?: boolean;
		onclick?: () => void;
		children: Snippet;
	} = $props();
</script>

{#if href}
	<a class="tile" class:red {href}>
		<Icon name={icon} size={28} stroke={2.2} />{@render children()}
	</a>
{:else}
	<button class="tile" class:on class:red {disabled} {onclick}>
		<Icon name={icon} size={28} stroke={2.2} />{@render children()}
	</button>
{/if}

<style>
	.tile {
		height: 84px;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.07);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 7px;
		color: #fff;
		font: 800 13px var(--font-body);
	}
	.on {
		background: rgba(255, 207, 74, 0.16);
		color: #ffcf4a;
	}
	.red {
		color: #ff8a96;
		background: rgba(216, 31, 54, 0.14);
	}
	.tile:disabled {
		opacity: 0.35;
	}
</style>
