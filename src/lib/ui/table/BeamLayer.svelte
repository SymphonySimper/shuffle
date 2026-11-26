<!--
	The beam, sparks and dissolving bits, drawn every frame something is
	happening: in a worker where the browser can (`OffscreenCanvas`), so the
	drawing costs the page's thread nothing.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { paint, type Scene } from './beams';
	import type { Dealer } from './dealer.svelte';
	import { STAGE_W } from './geometry';

	let { dealer, height, scale }: { dealer: Dealer; height: number; scale: number } = $props();

	let canvas = $state<HTMLCanvasElement>();
	// All soft glow, so no sharper than 1.5x: a sharper canvas cost an old phone ~4 fps in Pile-Up.
	const dpr = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 1.5) : 1;
	const k = $derived(scale * dpr);

	type Painter = { size(w: number, h: number, k: number): void; draw(s: Scene | null): void };
	let painter = $state<Painter>();

	function inWorker(c: HTMLCanvasElement): [Painter, () => void] {
		const off = c.transferControlToOffscreen();
		const worker = new Worker(new URL('./beam.worker.ts', import.meta.url), { type: 'module' });
		worker.postMessage({ canvas: off }, [off]);
		return [
			{
				size: (w, h, k) => worker.postMessage({ w, h, k }),
				draw: (scene) => worker.postMessage({ scene })
			},
			() => worker.terminate()
		];
	}
	function onPage(c: HTMLCanvasElement): Painter {
		const ctx = c.getContext('2d')!;
		let at = 1;
		return {
			size: (w, h, k) => {
				c.width = w;
				c.height = h;
				at = k;
			},
			draw: (scene) => {
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				ctx.clearRect(0, 0, c.width, c.height);
				if (!scene) return;
				ctx.setTransform(at, 0, 0, at, 0, 0);
				paint(ctx, scene);
			}
		};
	}

	onMount(() => {
		const c = canvas!;
		const [p, stop] = 'transferControlToOffscreen' in c ? inWorker(c) : [onPage(c), () => {}];
		painter = p;
		let dirty = false;
		const off = dealer.onFrame(() => {
			if (!dealer.busy && !dirty) return;
			dirty = dealer.busy;
			p.draw(dirty ? dealer.scene() : null);
		});
		return () => {
			off();
			stop();
		};
	});
	$effect(() => painter?.size(Math.round(STAGE_W * k), Math.round(height * k), k));
</script>

<canvas bind:this={canvas} style:width="{STAGE_W}px" style:height="{height}px"></canvas>

<style>
	canvas {
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none;
	}
</style>
