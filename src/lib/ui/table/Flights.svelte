<!-- Draws the cards and chips in flight, over everything, and flies each one. -->
<script lang="ts">
	import { gsap } from 'gsap';
	import { quality } from '#lib/client/quality.svelte.ts';
	import TrayChip from '../kit/TrayChip.svelte';
	import { dealFlyMs, flyMs, LIE, type Flight, type Flights } from './flights.svelte';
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
		const st = { t: 0, hop: 0 };
		const render = () => {
			const e = along(st.t);
			const air = 4 * st.t * (1 - st.t);
			const s = (s0 + (s1 - s0) * e) * (1 + (card ? 0.06 : 0.22) * air);
			const sq = q0 + (q1 - q0) * e + (card ? 0.16 : 0.12) * air;
			const y =
				dy * e - lift * (card ? air : 4 * e * (1 - e)) - 5 * s1 * Math.sin(Math.PI * st.hop);
			node.style.transform = `translate(-50%,-50%) translate(${(dx * e).toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)},${(s * sq).toFixed(4)}) rotate(${(spin * turn(st.t)).toFixed(2)}deg)`;
		};
		node.style.visibility = 'hidden';
		render();
		const tl = gsap.timeline({
			delay: f.delay / 1000,
			onStart: () => void (node.style.visibility = ''),
			onUpdate: render,
			onComplete: () => {
				flights.landed(f.id);
				f.done?.();
			}
		});
		tl.to(st, { t: 1, duration: (card ? dealFlyMs() : flyMs()) / 1000, ease: 'none' });
		if (!card && !calm && !f.slide) tl.to(st, { hop: 1, duration: 0.16, ease: 'sine.out' });
		return { destroy: () => void tl.kill() };
	}
</script>

<div class="flights">
	{#each flights.list as f (f.id)}
		<div class="fly" style:left="{f.from[0]}px" style:top="{f.from[1]}px" use:fly={f}>
			{#if f.kind === 'card'}
				<PCard card={null} w={34} />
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
		z-index: 60;
	}
	.fly {
		position: absolute;
		/* its own layer: moved every frame, never redrawn (AGENTS.md, "Smooth on old phones") */
		will-change: transform;
	}
</style>
