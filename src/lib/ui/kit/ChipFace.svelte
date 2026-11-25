<!--
	The face of a chip: its colour, the dark line and the white edge stripes,
	turned by `turn` so a pile doesn't line up. It fills its parent, which sets
	the size, shadow and font.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { CHIP_COLOR } from '../table/chips';

	let { d, turn = 0, children }: { d: number; turn?: number; children?: Snippet } = $props();
</script>

<span class="face" style:--c={CHIP_COLOR[d]} style:--r="{turn}deg">
	{#if children}<span class="v">{@render children()}</span>{/if}
</span>

<style>
	.face {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--chip-line), var(--c);
	}
	.face::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		transform: rotate(var(--r));
		background: var(--chip-stripes);
		mask: var(--chip-rim);
	}
	.v {
		position: relative;
	}
</style>
