<!--
	The dealer's beam carrying chips across the felt: it grips the pile at
	`pick`, the chip lifts, arcs over (with its shadow on the felt and a trail
	of motes) and lands at `drop` with a little squash, then the beam lets go.
	Stage coordinates; positioned on the flat overlay.
-->
<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import { CHIP_COLOR } from './chips';
	import type { Dealer } from './dealer.svelte';
	import type { Pt } from './geometry';

	let {
		dealer,
		pick,
		drop,
		chip,
		delay = 0,
		onpick,
		ondrop,
		ondone
	}: {
		dealer: Dealer;
		/** Where the chips are, and where they go. */
		pick: Pt;
		drop: Pt;
		/** Denomination shown (sets the chip colour). */
		chip: number;
		/** Milliseconds before the beam reaches for it. */
		delay?: number;
		onpick?: () => void;
		ondrop?: () => void;
		ondone?: () => void;
	} = $props();

	let chipEl = $state<HTMLElement>();
	let shadowEl = $state<HTMLElement>();
	let shown = $state(false);

	onMount(() => {
		// x, y on the felt; h above it; squash
		const p = { x: pick[0], y: pick[1], h: 0, sx: 1, sy: 1 };
		const render = () => {
			if (chipEl)
				chipEl.style.transform = `translate(${p.x}px, ${p.y - p.h}px) translate(-50%, -50%) scale(${p.sx}, ${p.sy * 0.72})`;
			if (shadowEl) {
				const k = 1 / (1 + p.h / 26);
				shadowEl.style.transform = `translate(${p.x}px, ${p.y + 4}px) translate(-50%, -50%) scale(${k})`;
				shadowEl.style.opacity = String(0.45 * k * k);
			}
		};
		let beam: ReturnType<Dealer['grab']> = null;
		const dist = Math.hypot(drop[0] - pick[0], drop[1] - pick[1]);
		const fly = Math.min(0.8, Math.max(0.45, dist / 380));
		let spark = 0;
		const tl = gsap.timeline({ delay: delay / 1000, onUpdate: render });
		tl.call(() => {
			dealer.look(pick[0]);
			beam = dealer.grab(() => [p.x, p.y - p.h], { halo: 12, hold: () => [chipEl] });
		})
			.call(
				() => {
					shown = true;
					onpick?.();
					dealer.look(drop[0]);
				},
				[],
				0.22
			)
			.to(p, { h: 7, sy: 1.08, sx: 0.95, duration: 0.16, ease: 'back.out(3)' }, 0.22)
			.to(p, { x: drop[0], y: drop[1], duration: fly, ease: 'power2.inOut' }, 0.38)
			.to(p, { h: 32, duration: fly * 0.45, ease: 'sine.out' }, 0.38)
			.to(p, { h: 0, duration: fly * 0.55, ease: 'power2.in' }, 0.38 + fly * 0.45)
			.to(p, { sx: 1, sy: 1, duration: fly * 0.5 }, 0.38)
			.to(
				p,
				{
					duration: fly,
					onUpdate: () => {
						if ((spark = (spark + 1) % 2) === 0) dealer.spark([p.x, p.y - p.h]);
					}
				},
				0.38
			)
			.to(p, { sy: 0.8, sx: 1.14, duration: 0.06 }, 0.38 + fly)
			.call(
				() => {
					ondrop?.();
					dealer.puff(drop, 22);
					dealer.release(beam);
				},
				[],
				0.38 + fly
			)
			.to(p, { sx: 1, sy: 1, duration: 0.4, ease: 'elastic.out(1.1,.35)' }, 0.44 + fly)
			.call(() => {
				shown = false;
				ondone?.();
			});
		render();
		return () => {
			tl.kill();
			dealer.release(beam);
		};
	});
</script>

<div class="carry" class:shown aria-hidden="true">
	<div class="shadow" bind:this={shadowEl}></div>
	<span class="chip" bind:this={chipEl} style:--c={CHIP_COLOR[chip]}>{chip}</span>
</div>

<style>
	.carry {
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none !important;
		visibility: hidden;
	}
	.carry.shown {
		visibility: visible;
	}
	.shadow,
	.chip {
		position: absolute;
		left: 0;
		top: 0;
		will-change: transform;
	}
	.shadow {
		width: 26px;
		height: 10px;
		border-radius: 50%;
		background: rgba(5, 1, 10, 0.9);
		filter: blur(2px);
	}
	.chip {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--c);
		color: #fff;
		font: 10px var(--font-chunky);
		box-shadow: 0 2.5px 0 rgba(0, 0, 0, 0.45);
	}
	.chip::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: repeating-conic-gradient(
			from 8deg,
			rgba(255, 255, 255, 0.92) 0 18deg,
			transparent 18deg 60deg
		);
		mask: radial-gradient(circle, transparent 60%, #000 62% 88%, transparent 90%);
	}
</style>
