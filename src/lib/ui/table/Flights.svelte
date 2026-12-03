<!-- Draws the cards and chips in flight, over everything, and flies each one. -->
<script lang="ts">
	import { gsap } from 'gsap';
	import { quality } from '#lib/client/quality.svelte.ts';
	import TrayChip from '../kit/TrayChip.svelte';
	import { dealFlyMs, flyMs, LIE, type Flight, type Flights } from './flights.svelte';
	import { playOnGpu } from './gpu';
	import PCard from './PCard.svelte';

	let { flights }: { flights: Flights } = $props();

	function fly(node: HTMLElement, f: Flight) {
		const dx = f.to[0] - f.from[0];
		const dy = f.to[1] - f.from[1];
		const card = f.kind === 'card';
		const calm = quality.low;
		const dist = Math.hypot(dx, dy);
		const lift =
			calm || f.slide ? 0 : card ? Math.min(26, dist * 0.1) : Math.min(80, 26 + dist * 0.2);
		const spin = card
			? (f.rot ?? 0)
			: calm || f.slide
				? 0
				: (dx >= 0 ? 1 : -1) * (300 + dist * 0.4);
		const s0 = f.startScale ?? 1;
		const s1 = f.endScale;
		const q0 = f.startSq ?? LIE;
		const q1 = f.endSq ?? LIE;
		const along = gsap.parseEase(card ? 'power3.out' : 'power1.out');
		const turn = gsap.parseEase(card ? 'back.out(1.6)' : 'power2.out');
		const flyS = (card ? dealFlyMs() : flyMs()) / 1000;
		const hopS = !card && !calm && !f.slide ? 0.16 : 0;
		const transform = (t: number, hop: number) => {
			const e = along(t);
			const air = 4 * t * (1 - t);
			const s = (s0 + (s1 - s0) * e) * (1 + (card ? 0.06 : 0.22) * air);
			const sq = q0 + (q1 - q0) * e + (card ? 0.16 : 0.12) * air;
			const y = dy * e - lift * (card ? air : 4 * e * (1 - e)) - 5 * s1 * Math.sin(Math.PI * hop);
			return `translate(-50%,-50%) translate(${(dx * e).toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)},${(s * sq).toFixed(4)}) rotate(${(spin * turn(t)).toFixed(2)}deg)`;
		};
		/** through the flight then the hop on landing, `k` from 0 to 1 */
		const at = (k: number) => {
			const s = k * (flyS + hopS);
			if (s < flyS || !hopS) return { transform: transform(Math.min(1, s / flyS), 0) };
			return { transform: transform(1, Math.sin(((s - flyS) / hopS) * (Math.PI / 2))) };
		};
		node.style.visibility = 'hidden';
		node.style.transform = transform(0, 0);
		let motion: Animation | undefined;
		// the GPU flies it; gsap only keeps a delay
		const go = () => {
			node.style.visibility = '';
			motion = playOnGpu(node, at, (flyS + hopS) * 1000);
			motion.onfinish = () => {
				flights.landed(f.id);
				f.done?.();
			};
		};
		// no delay: in the frame it is made, or what it replaces is gone a frame before it shows
		const tl = f.delay > 0 ? gsap.delayedCall(f.delay / 1000, go) : (go(), null);
		return {
			destroy: () => {
				tl?.kill();
				motion?.cancel();
			}
		};
	}
</script>

<div class="flights">
	{#each flights.list as f (f.id)}
		<div class="fly" style:left="{f.from[0]}px" style:top="{f.from[1]}px" use:fly={f}>
			{#if f.kind === 'card'}
				<PCard card={f.card ?? null} w={34} />
			{:else}
				<TrayChip d={f.d} size={40} />
			{/if}
		</div>
	{/each}
</div>

<style>
	.flights {
		position: fixed;
		inset: 0;
		pointer-events: none;
		/* over the table and your dock, under the showdown and any sheet */
		z-index: 30;
	}
	.fly {
		position: absolute;
		/* its own layer: moved every frame, never redrawn (AGENTS.md, "Smooth on old phones") */
		will-change: transform;
	}
</style>
