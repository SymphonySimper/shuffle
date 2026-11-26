<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import TrayChip from '../kit/TrayChip.svelte';
	import type { Dealer } from './dealer.svelte';
	import { onPath, playOnGpu } from './gpu';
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
		pick: Pt;
		drop: Pt;
		chip: number;
		delay?: number;
		onpick?: () => void;
		ondrop?: () => void;
		ondone?: () => void;
	} = $props();

	let chipEl = $state<HTMLElement>();
	let shadowEl = $state<HTMLElement>();
	let shown = $state(false);

	onMount(() => {
		type Pos = { x: number; y: number; h: number; sx: number; sy: number };
		const p: Pos = { x: pick[0], y: pick[1], h: 0, sx: 1, sy: 1 };
		const chipAt = (q: Pos) => ({
			transform: `translate(${q.x.toFixed(2)}px, ${(q.y - q.h).toFixed(2)}px) translate(-50%, -50%) scale(${q.sx.toFixed(4)}, ${(q.sy * 0.72).toFixed(4)})`
		});
		const shadowAt = (q: Pos) => {
			const k = 1 / (1 + q.h / 26);
			return {
				transform: `translate(${q.x.toFixed(2)}px, ${(q.y + 4).toFixed(2)}px) translate(-50%, -50%) scale(${k.toFixed(4)})`,
				opacity: (0.45 * k * k).toFixed(3)
			};
		};
		const dist = Math.hypot(drop[0] - pick[0], drop[1] - pick[1]);
		const fly = Math.min(0.8, Math.max(0.45, dist / 380));
		/** the chip's path, on any timeline */
		const path = (tl: gsap.core.Timeline, q: Pos) =>
			tl
				.to(q, { h: 7, sy: 1.08, sx: 0.95, duration: 0.16, ease: 'back.out(3)' }, 0.22)
				.to(q, { x: drop[0], y: drop[1], duration: fly, ease: 'power2.inOut' }, 0.38)
				.to(q, { h: 32, duration: fly * 0.45, ease: 'sine.out' }, 0.38)
				.to(q, { h: 0, duration: fly * 0.55, ease: 'power2.in' }, 0.38 + fly * 0.45)
				.to(q, { sx: 1, sy: 1, duration: fly * 0.5 }, 0.38)
				.to(q, { sy: 0.8, sx: 1.14, duration: 0.06 }, 0.38 + fly)
				.to(q, { sx: 1, sy: 1, duration: 0.4, ease: 'elastic.out(1.1,.35)' }, 0.44 + fly);
		// The GPU moves the chip and its shadow along the path; gsap moves `p`
		// along it too, for the beam that holds the chip.
		const along = onPath(p, path);
		const motions: Animation[] = [];
		if (chipEl) Object.assign(chipEl.style, chipAt(p));
		if (shadowEl) Object.assign(shadowEl.style, shadowAt(p));

		let beam: ReturnType<Dealer['grab']> = null;
		let spark = 0;
		const tl = gsap.timeline({ delay: delay / 1000 });
		path(tl, p);
		tl.call(
			() => {
				dealer.look(pick[0]);
				beam = dealer.grab(() => [p.x, p.y - p.h], { halo: 12, hold: () => [chipEl] });
				if (chipEl) motions.push(playOnGpu(chipEl, along.keys(chipAt), along.ms));
				if (shadowEl) motions.push(playOnGpu(shadowEl, along.keys(shadowAt), along.ms));
			},
			[],
			0
		)
			.call(
				() => {
					shown = true;
					onpick?.();
					dealer.look(drop[0]);
				},
				[],
				0.22
			)
			.to(
				{},
				{
					duration: fly,
					onUpdate: () => {
						if ((spark = (spark + 1) % 2) === 0) dealer.spark([p.x, p.y - p.h]);
					}
				},
				0.38
			)
			.call(
				() => {
					ondrop?.();
					dealer.puff(drop, 22);
					dealer.release(beam);
				},
				[],
				0.38 + fly
			)
			.call(
				() => {
					shown = false;
					ondone?.();
				},
				[],
				along.ms / 1000
			);
		return () => {
			tl.kill();
			along.kill();
			motions.forEach((m) => m.cancel());
			dealer.release(beam);
		};
	});
</script>

<div class="carry" class:shown aria-hidden="true">
	<div class="shade" bind:this={shadowEl}></div>
	<span class="chip" bind:this={chipEl}><TrayChip d={chip} size={26} /></span>
</div>

<style>
	.carry {
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none;
		visibility: hidden;
	}
	.carry.shown {
		visibility: visible;
	}
	.shade,
	.chip {
		position: absolute;
		left: 0;
		top: 0;
		will-change: transform;
	}
	.shade {
		width: 26px;
		height: 10px;
		border-radius: 50%;
		/* soft-edged by its gradient, not a blur filter redrawn as it moves */
		background: radial-gradient(closest-side, rgba(5, 1, 10, 0.9) 55%, rgba(5, 1, 10, 0));
	}
	.chip {
		display: grid;
	}
</style>
