<!--
	A played card in Telly's beam: lifted out of the hand it came from, carried
	in an arc to the middle of the table, growing to the size of the pile's
	cards, then dropped flat onto the pile with a little bounce. Stage px.
-->
<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import type { Dealer } from '../table/dealer.svelte';
	import { LIE } from '../table/flights.svelte';
	import { onPath, playOnGpu } from '../table/gpu';
	import type { Pt } from '../table/geometry';
	import Face from './Face.svelte';

	let {
		dealer,
		card,
		from,
		to,
		w0,
		w1,
		rot0 = 0,
		rot1,
		ondone
	}: {
		dealer: Dealer;
		card: number;
		/** where it leaves, and its width there */
		from: Pt;
		w0: number;
		/** where it lands on the pile, and its width lying there */
		to: Pt;
		w1: number;
		rot0?: number;
		rot1: number;
		ondone: () => void;
	} = $props();

	/** drawn at the pile's size and scaled down to start with, so it stays sharp */
	const W = $derived(Math.max(w0, w1));
	let el = $state<HTMLElement>();

	onMount(() => {
		type Pos = { x: number; y: number; h: number; w: number; sq: number; rot: number };
		const p: Pos = { x: from[0], y: from[1], h: 0, w: w0, sq: 1, rot: rot0 };
		// turned in the felt's plane, then flattened as the felt is: lands exactly as the pile shows it
		const look = (q: Pos) => {
			const k = q.w / W;
			return {
				transform: `translate(${q.x.toFixed(2)}px, ${(q.y - q.h).toFixed(2)}px) translate(-50%, -50%) scale(${k.toFixed(4)}, ${(k * q.sq).toFixed(4)}) rotate(${q.rot.toFixed(2)}deg)`
			};
		};
		const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
		const fly = Math.min(0.7, Math.max(0.42, dist / 520));
		const path = (tl: gsap.core.Timeline, q: Pos) =>
			tl
				// lifted out of the hand
				.to(q, { h: 18, w: w0 * 1.06, duration: 0.16, ease: 'back.out(2.5)' }, 0.04)
				// across, up and over, turning to lie the way it will on the pile
				.to(q, { x: to[0], y: to[1], rot: rot1, duration: fly, ease: 'power2.inOut' }, 0.2)
				.to(q, { h: 46, duration: fly * 0.45, ease: 'sine.out' }, 0.2)
				.to(q, { h: 0, duration: fly * 0.55, ease: 'power2.in' }, 0.2 + fly * 0.45)
				.to(q, { w: w1 * 1.12, sq: LIE, duration: fly, ease: 'power1.inOut' }, 0.2)
				// lands a touch big and settles into the pile
				.to(q, { w: w1, duration: 0.32, ease: 'elastic.out(1.1,.4)' }, 0.2 + fly);
		// The GPU moves the card along the path; gsap moves `p` along it too, for
		// the beam that holds it.
		const along = onPath(p, path);
		if (el) Object.assign(el.style, look(p));
		const motion = el ? playOnGpu(el, along.keys(look), along.ms) : undefined;
		along.kill();
		let beam: ReturnType<Dealer['grab']> = null;
		const tl = gsap.timeline({ onComplete: () => ondone() });
		path(tl, p);
		tl.call(
			() => {
				dealer.look(from[0]);
				beam = dealer.grab(() => [p.x, p.y - p.h], { halo: 16, hold: () => [el] });
			},
			[],
			0
		)
			.call(() => dealer.look(to[0]), [], 0.2)
			.call(
				() => {
					dealer.release(beam);
					dealer.puff(to, w1 * 0.8);
				},
				[],
				0.2 + fly
			);
		return () => {
			tl.kill();
			motion?.cancel();
			dealer.release(beam);
		};
	});
</script>

<div class="thrown" bind:this={el} aria-hidden="true">
	<Face {card} w={W} />
</div>

<style>
	.thrown {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 3;
		pointer-events: none;
		will-change: transform;
	}
</style>
