<!--
	Telly's loan offer: a red beam from his bow tie with a stack of chips swinging
	on the end, dangled at `target` (where a broke player's stack would sit), or
	straight down in front of him when the offer is yours. Stage coordinates;
	it follows his planned pose on the GPU (`Poses.follow`).
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import ChipStack from './ChipStack.svelte';
	import { CHIP_T } from './chips';
	import { IDLE, type Dealer } from './dealer.svelte';
	import type { Pt, View } from './geometry';
	import { loopOnGpu } from './gpu';
	import type { Pose } from './pose';

	let { dealer, target, close }: { dealer: Dealer; target: Pt; close: boolean } = $props();

	const CHIPS = [50, 25, 50, 5];
	/** The stack hangs in the air, seen from a little above: faces squashed to `SQUASH`. */
	const SQUASH = 0.5;
	const RISE = Math.sqrt(1 - SQUASH ** 2);
	const VIEW: View = {
		at: (x, y, h = 0) => [x, y * SQUASH - h * RISE],
		m: [1, 0, 0, SQUASH],
		eye: [0, 1]
	};
	/** A little bigger than a pile on the felt, and hung by the middle of its top chip. */
	const SIZE = 1.15;
	const hang = `scale(${SIZE}) translateY(${(CHIPS.length * CHIP_T * RISE).toFixed(2)}px)`;

	let bob = $state<HTMLElement>();
	let el = $state<HTMLElement>();
	let rope = $state<HTMLElement>();
	let stack = $state<HTMLElement>();
	const uses = ['tilt', 'leanT', 'dx', 'leanX', 'leanY'] as const;
	$effect(() => {
		const [tx, ty] = target;
		const reach = (p: Pose) => {
			const [sx, sy] = dealer.sourceOf(p);
			const dx = close ? 0 : tx - sx;
			const dy = close ? 1 : ty - sy;
			return {
				sx,
				sy,
				angle: (-Math.atan2(dx, dy) * 180) / Math.PI,
				len: close ? 64 : Math.max(40, Math.hypot(dx, dy) - 20)
			};
		};
		return dealer.poses.follow([
			{
				el: () => el,
				uses,
				look: (p) => {
					const { sx, sy, angle } = reach(p);
					return { transform: `translate(${sx}px, ${sy}px) rotate(${angle.toFixed(1)}deg)` };
				}
			},
			{ el: () => rope, uses, look: (p) => ({ transform: `scaleY(${reach(p).len})` }) },
			{ el: () => stack, uses, look: (p) => ({ transform: `translateY(${reach(p).len}px)` }) }
		]);
	});
	$effect(() => {
		if (dealer.calm || !bob) return;
		const a = loopOnGpu(
			bob,
			[{ transform: 'none' }, { transform: `translateY(${IDLE.bob}px)` }],
			IDLE.bobMs,
			dealer.idleStart
		);
		return () => a.cancel();
	});
</script>

<div class="bait" bind:this={bob} aria-hidden="true">
	<div class="bait" class:still={quality.low} bind:this={el}>
		<div class="swing">
			<div class="rope" bind:this={rope}></div>
			<div class="stack" bind:this={stack}>
				<div class="hang" style:transform={hang}>
					<ChipStack view={VIEW} chips={CHIPS} seed={7} />
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	.bait {
		position: absolute;
		left: 0;
		top: 0;
		width: 0;
		height: 0;
		pointer-events: none;
	}
	.swing {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		animation:
			drop-in 0.5s cubic-bezier(0.3, 1.4, 0.5, 1) both,
			sway 2.2s ease-in-out 0.5s infinite;
	}
	.still .swing {
		animation: none;
	}
	@keyframes drop-in {
		from {
			transform: scale(0.2);
			opacity: 0;
		}
	}
	@keyframes sway {
		0%,
		100% {
			transform: rotate(7deg);
		}
		50% {
			transform: rotate(-7deg);
		}
	}
	/* 1px tall, stretched to length: its glow is drawn inside its box, as a shadow would stretch too */
	.rope {
		position: absolute;
		left: -18px;
		top: 0;
		width: 36px;
		height: 1px;
		transform-origin: top;
		background: linear-gradient(
			90deg,
			transparent,
			rgba(255, 60, 90, 0.2) 25%,
			rgba(255, 60, 90, 0.45) 36%,
			rgba(255, 90, 110, 0.95) 39% 61%,
			rgba(255, 60, 90, 0.45) 64%,
			rgba(255, 60, 90, 0.2) 75%,
			transparent
		);
		mask-image: linear-gradient(#000, rgba(0, 0, 0, 0.45));
	}
	.rope::before {
		content: '';
		position: absolute;
		inset: 0 16.5px;
		background: #ffd0d6;
		opacity: 0.85;
	}
	.stack,
	.hang {
		position: absolute;
		left: 0;
		top: 0;
	}
	.hang {
		transform-origin: 0 0;
	}
</style>
