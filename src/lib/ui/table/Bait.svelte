<!--
	Telly's loan offer: a red beam from his bow tie with a stack of chips swinging
	on the end, dangled at `target` (where a broke player's stack would sit), or
	straight down in front of him when the offer is yours. Stage coordinates;
	follows him every frame.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import ChipStack from './ChipStack.svelte';
	import { CHIP_T } from './chips';
	import type { Dealer } from './dealer.svelte';
	import type { Pt, View } from './geometry';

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

	let el = $state<HTMLElement>();
	let rope = $state<HTMLElement>();
	let stack = $state<HTMLElement>();
	onMount(() =>
		dealer.onFrame(() => {
			const [sx, sy] = dealer.source();
			const dx = close ? 0 : target[0] - sx;
			const dy = close ? 1 : target[1] - sy;
			const angle = (-Math.atan2(dx, dy) * 180) / Math.PI;
			const len = close ? 64 : Math.max(40, Math.hypot(dx, dy) - 20);
			el?.style.setProperty(
				'transform',
				`translate(${sx}px, ${sy}px) rotate(${angle.toFixed(1)}deg)`
			);
			rope?.style.setProperty('transform', `scaleY(${len})`);
			stack?.style.setProperty('transform', `translateY(${len}px)`);
		})
	);
</script>

<div class="bait" class:still={quality.low} bind:this={el} aria-hidden="true">
	<div class="swing">
		<div class="rope" bind:this={rope}></div>
		<div class="stack" bind:this={stack}>
			<div class="hang" style:transform={hang}>
				<ChipStack view={VIEW} chips={CHIPS} seed={7} />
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
	.rope {
		position: absolute;
		left: -4px;
		top: 0;
		width: 8px;
		height: 1px;
		transform-origin: top;
		background: linear-gradient(rgba(255, 90, 110, 0.95), rgba(255, 90, 110, 0.4));
		box-shadow: 0 0 12px 3px rgba(255, 60, 90, 0.45);
	}
	.rope::before {
		content: '';
		position: absolute;
		inset: 0 2.5px;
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
