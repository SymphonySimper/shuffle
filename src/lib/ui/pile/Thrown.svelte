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
		const p = { x: from[0], y: from[1], h: 0, w: w0, sq: 1, rot: rot0 };
		const render = () => {
			if (!el) return;
			const k = p.w / W;
			// turned in the felt's plane, then flattened as the felt is: lands exactly as the pile shows it
			el.style.transform = `translate(${p.x}px, ${p.y - p.h}px) translate(-50%, -50%) scale(${k}, ${k * p.sq}) rotate(${p.rot}deg)`;
		};
		const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
		const fly = Math.min(0.7, Math.max(0.42, dist / 520));
		let beam: ReturnType<Dealer['grab']> = null;
		const tl = gsap.timeline({ onUpdate: render, onComplete: () => ondone() });
		tl.call(() => {
			dealer.look(from[0]);
			beam = dealer.grab(() => [p.x, p.y - p.h], { halo: 16, hold: () => [el] });
		})
			// lifted out of the hand
			.to(p, { h: 18, w: w0 * 1.06, duration: 0.16, ease: 'back.out(2.5)' }, 0.04)
			.call(() => dealer.look(to[0]), [], 0.2)
			// across, up and over, turning to lie the way it will on the pile
			.to(p, { x: to[0], y: to[1], rot: rot1, duration: fly, ease: 'power2.inOut' }, 0.2)
			.to(p, { h: 46, duration: fly * 0.45, ease: 'sine.out' }, 0.2)
			.to(p, { h: 0, duration: fly * 0.55, ease: 'power2.in' }, 0.2 + fly * 0.45)
			.to(p, { w: w1 * 1.12, sq: LIE, duration: fly, ease: 'power1.inOut' }, 0.2)
			.call(
				() => {
					dealer.release(beam);
					dealer.puff(to, w1 * 0.8);
				},
				[],
				0.2 + fly
			)
			// lands a touch big and settles into the pile
			.to(p, { w: w1, duration: 0.32, ease: 'elastic.out(1.1,.4)' }, 0.2 + fly);
		render();
		return () => {
			tl.kill();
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
