<script lang="ts">
	import { onMount } from 'svelte';
	import type { Dealer } from './dealer.svelte';
	import { STAGE_W } from './geometry';

	let { dealer, height, scale }: { dealer: Dealer; height: number; scale: number } = $props();

	let canvas = $state<HTMLCanvasElement>();
	const dpr = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 2) : 1;
	const k = $derived(scale * dpr);

	onMount(() => {
		const ctx = canvas!.getContext('2d')!;
		let dirty = false;
		return dealer.onFrame(() => {
			if (!dealer.busy && !dirty) return;
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.clearRect(0, 0, canvas!.width, canvas!.height);
			dirty = dealer.busy;
			if (!dirty) return;
			ctx.setTransform(k, 0, 0, k, 0, 0);
			dealer.draw(ctx);
		});
	});
</script>

<canvas
	bind:this={canvas}
	width={Math.round(STAGE_W * k)}
	height={Math.round(height * k)}
	style:width="{STAGE_W}px"
	style:height="{height}px"
></canvas>

<style>
	canvas {
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none !important;
	}
</style>
