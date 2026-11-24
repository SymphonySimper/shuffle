<!--
	A player's two dealt cards going from the felt into their hand: they sit a
	moment, lift, swing over to the player in an arc and fan out. The dealer's
	beam holds them on the way, reading where they are every frame so it never
	lags. With `toss`, the reverse: a folded hand is thrown back onto the felt
	and fades (the beam takes it from there, see Table's muck()).

	Draw it under the seat tiles so the cards slip behind the player's tile.
	Positions are stage px from `anchor`; each card is placed by its bottom
	centre (see HeldCard in geometry.ts).
-->
<script module lang="ts">
	import type { HeldCard } from './geometry';

	/** A card lying on the felt, as seen on screen: squashed by the tilt (sy < sx). */
	export interface Lying extends HeldCard {
		sx: number;
		sy: number;
	}
	/** When, as a fraction of the pickup, the pair has landed, been lifted, carried and fanned. */
	export const PICK_PATH = { landed: 0.24, gripped: 0.32, arrived: 0.78, fanned: 0.9 };
</script>

<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import type { Dealer } from './dealer.svelte';
	import PCard from './PCard.svelte';
	import type { Pt } from './geometry';

	let {
		anchor,
		from,
		to,
		w,
		delay = 0,
		duration = 950,
		toss = false,
		dealer,
		ondone
	}: {
		anchor: Pt;
		/** The pair on the felt. */
		from: [Lying, Lying];
		/** The pair in hand. */
		to: [HeldCard, HeldCard];
		/** Width of a held card. */
		w: number;
		delay?: number;
		duration?: number;
		toss?: boolean;
		/** Holds the pair with its beam on the way (not for a toss). */
		dealer?: Dealer;
		ondone?: () => void;
	} = $props();

	type Pose = { x: number; y: number; rot: number; sx: number; sy: number; o: number };
	const T = PICK_PATH;
	const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
	const mix = (a: Pose, b: Pose, k: number): Pose => ({
		x: lerp(a.x, b.x, k),
		y: lerp(a.y, b.y, k),
		rot: lerp(a.rot, b.rot, k),
		sx: lerp(a.sx, b.sx, k),
		sy: lerp(a.sy, b.sy, k),
		o: lerp(a.o, b.o, k)
	});
	const seg = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
	const lift = gsap.parseEase('power2.out');
	const swing = gsap.parseEase('power2.inOut');
	const settle = gsap.parseEase('back.out(2.2)');
	const fall = gsap.parseEase('power2.in');

	/** Where card i is at time t (0..1 of the whole pickup). */
	function poseAt(i: 0 | 1, t: number): Pose {
		const start: Pose = { ...from[i], o: 1 };
		const end: Pose = { ...to[i], sx: 1, sy: 1, o: 1 };
		if (toss) {
			// up out of the hand, then down onto the felt, fading
			const up: Pose = { ...end, y: end.y - 10, rot: end.rot + (i ? 8 : -8) };
			if (t < 0.3) return mix(end, up, lift(t / 0.3));
			const k = fall(seg(t, 0.3, 1));
			return { ...mix(up, start, k), o: 1 - k };
		}
		const lifted: Pose = { ...start, y: start.y - 6, sy: start.sx };
		const mx = (to[0].x + to[1].x) / 2;
		const my = (to[0].y + to[1].y) / 2;
		const lean = (to[0].rot + to[1].rot) / 2;
		const carried: Pose = {
			x: mx + (i ? 3 : -3),
			y: my,
			rot: lean + (i ? 3 : -3),
			sx: 1,
			sy: 1,
			o: 1
		};
		if (t < T.landed) return start;
		if (t < T.gripped) return mix(start, lifted, lift(seg(t, T.landed, T.gripped)));
		if (t < T.arrived) {
			// an arc: up and over, bowing away from the table's middle
			const k = swing(seg(t, T.gripped, T.arrived));
			const p = mix(lifted, carried, k);
			const d = Math.hypot(carried.x - lifted.x, carried.y - lifted.y);
			p.y -= Math.min(40, d * 0.22) * 4 * k * (1 - k);
			p.rot += (i ? 4 : -4) * Math.sin(Math.PI * k);
			return p;
		}
		return mix(carried, end, settle(seg(t, T.arrived, T.fanned)));
	}

	let cardEls = $state<HTMLElement[]>([]);
	const st = { t: 0 };
	const place = (i: 0 | 1) => {
		const p = poseAt(i, st.t);
		const el = cardEls[i];
		if (!el) return;
		el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotate(${p.rot.toFixed(2)}deg) scale(${p.sx.toFixed(4)}, ${p.sy.toFixed(4)})`;
		el.style.opacity = p.o.toFixed(3);
	};
	/** The middle of the pair right now, in stage px (where the beam holds it). */
	function middle(): Pt {
		const c = ([0, 1] as const).map((i) => {
			const p = poseAt(i, st.t);
			const a = (p.rot * Math.PI) / 180;
			const half = 0.7 * w * p.sy;
			return [anchor[0] + p.x + Math.sin(a) * half, anchor[1] + p.y - Math.cos(a) * half];
		});
		return [(c[0]![0] + c[1]![0]) / 2, (c[0]![1] + c[1]![1]) / 2];
	}

	onMount(() => {
		place(0);
		place(1);
		const D = duration / 1000;
		const tl = gsap.timeline({
			delay: delay / 1000,
			onUpdate: () => (place(0), place(1)),
			onComplete: () => ondone?.()
		});
		tl.to(st, { t: 1, duration: D, ease: 'none' });
		if (dealer && !toss) {
			let beam: ReturnType<Dealer['grab']> = null;
			tl.call(
				() => {
					dealer.look(middle()[0]);
					beam = dealer.grab(middle, { halo: w * 0.45, power: 0.6, hold: () => cardEls });
				},
				[],
				0
			)
				.call(() => dealer.look(anchor[0]), [], T.gripped * D)
				.call(() => dealer.release(beam), [], T.arrived * D);
			return () => {
				tl.kill();
				dealer.release(beam);
			};
		}
		return () => tl.kill();
	});
</script>

{#each [0, 1] as i (i)}
	<div
		class="pc"
		bind:this={cardEls[i]}
		style:left="{anchor[0]}px"
		style:top="{anchor[1]}px"
		style:width="{w}px"
		style:height="{w * 1.4}px"
		style:margin="{-w * 1.4}px 0 0 {-w / 2}px"
	>
		<PCard card={null} {w} />
	</div>
{/each}

<style>
	.pc {
		position: absolute;
		pointer-events: none !important;
		transform-origin: 50% 100%;
		filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.45));
	}
</style>
