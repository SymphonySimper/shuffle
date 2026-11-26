<!--
	A pile of chips on the felt (drawn by `ChipStack`), seen from the table's
	camera (`upright` in geometry.ts, perspective included): one flat picture
	standing upright where the camera sees the pile, drawn above the tilted
	table (Felt's `lying`), nearer piles on top. A phone draws that picture
	once and reuses it every frame. Built from 3D slices, every slice was its
	own layer that got sorted and redrawn on every frame anything moved, which
	held an old phone to 10 fps; even one 3D picture per pile inside the tilted
	table was drawn offscreen every frame. See AGENTS.md, "Smooth on old phones".
-->
<script lang="ts">
	import ChipStack from './ChipStack.svelte';
	import { CHIP_R, chipCast } from './chips';
	import { project, upright } from './geometry';

	let {
		u,
		v,
		chips,
		seed = 1,
		label = true,
		size = 1
	}: {
		u: number;
		v: number;
		chips: number[];
		seed?: number;
		label?: boolean;
		size?: number;
	} = $props();

	/** How far in front of the pile's spot the picture stands, so the felt never cuts it. */
	const front = $derived.by(() => {
		const cast = chipCast(chips.length);
		return Math.max(CHIP_R + 4, cast.y + cast.s / 2) + 1;
	});
	/** How the camera sees this spot (perspective: piles lower down are seen more from above). */
	const view = $derived(upright(u, v, front, size));
	/** Where the picture stands on the stage, and how big perspective makes it. */
	const stands = $derived.by(() => {
		const [x, y, k] = project(u, v + front * size);
		return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(k * size).toFixed(4)})`;
	});
</script>

{#if chips.length}
	<div
		class="pile"
		style:z-index={Math.round(v)}
		style:transform={stands}
		style:--fs={size < 1 ? `${(11 / size ** 0.6).toFixed(1)}px` : undefined}
	>
		<ChipStack {view} {chips} {label} seed={seed * 7919 + Math.round(u * 31 + v)} grounded />
	</div>
{/if}

<style>
	.pile {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		pointer-events: none;
	}
</style>
