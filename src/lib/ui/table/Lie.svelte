<!--
	Something lying on the felt at (u, v), drawn flat above the tilted table
	(Felt's `lying`) instead of inside it: placed where the camera sees that
	spot and squashed the way the felt is seen there. Inside, felt units
	round (0, 0). A part inside the 3D table is its own depth-sorted layer,
	drawn offscreen every frame; dozens of them held an old phone well under
	90 fps (AGENTS.md, "Smooth on old phones"). Nearer things lie on top;
	things in one stack share a `depth` and lie in the order they come.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { project, upright } from './geometry';

	let { u, v, depth, children }: { u: number; v: number; depth?: number; children: Snippet } =
		$props();

	const z = $derived(Math.round(depth ?? v));
	const shape = $derived.by(() => {
		const [x, y, k] = project(u, v);
		const m = upright(u, v, 0, 1).m.map((n) => (n * k).toFixed(4));
		return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) matrix(${m.join(', ')}, 0, 0)`;
	});
</script>

<div class="lie" style:z-index={z} style:transform={shape}>
	{@render children()}
</div>

<style>
	.lie {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
	}
</style>
