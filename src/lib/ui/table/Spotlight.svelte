<!--
	The lights go down on everyone but the winners: a pool of light stays on
	each, for a moment before the results. One still picture that fades in and
	out; with low effects it shows without fading.
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { Pt } from './geometry';

	/** `at`: the winners, on the screen; `r`: the pool's radius in screen px */
	let { at, r }: { at: Pt[]; r: number } = $props();

	let shown = $state<Pt[]>([]);
	$effect(() => {
		if (at.length) shown = at;
	});
	const holes = $derived(
		shown
			.map(
				([x, y]) =>
					`radial-gradient(circle ${r * 1.7}px at ${x}px ${y}px, transparent ${(100 / 1.7).toFixed(0)}%, #000 100%)`
			)
			.join(', ')
	);
</script>

<div class="spot" class:on={at.length > 0} class:calm={quality.low} aria-hidden="true">
	<div class="dark" style:mask-image={holes}></div>
	{#each shown as [x, y], i (i)}
		<div class="pool" style:left="{x}px" style:top="{y}px" style:--r="{r}px"></div>
	{/each}
</div>

<style>
	.spot {
		position: fixed;
		inset: 0;
		/* over the table and your dock, under flying chips and the showdown */
		z-index: 25;
		overflow: hidden;
		pointer-events: none;
		opacity: 0;
		transition: opacity 0.5s ease;
	}
	.spot.on {
		opacity: 1;
		transition: opacity 0.7s ease 0.15s;
	}
	.calm,
	.calm.on {
		transition: none;
	}
	.dark {
		position: absolute;
		inset: 0;
		background: rgba(8, 2, 14, 0.62);
		mask-composite: intersect;
	}
	.pool {
		position: absolute;
		width: calc(var(--r) * 2.4);
		height: calc(var(--r) * 2.4);
		transform: translate(-50%, -50%);
		border-radius: 50%;
		background: radial-gradient(
			closest-side,
			rgba(255, 214, 130, 0.16) 0%,
			rgba(255, 196, 90, 0.08) 55%,
			transparent 100%
		);
	}
</style>
