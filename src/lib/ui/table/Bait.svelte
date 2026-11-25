<!--
	Telly's loan offer: a red beam from his bow tie with a stack of chips swinging
	on the end, dangled at `target` (where a broke player's stack would sit), or
	straight down in front of him when the offer is yours. Stage coordinates;
	follows him every frame.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import TrayChip from '../kit/TrayChip.svelte';
	import type { Dealer } from './dealer.svelte';
	import type { Pt } from './geometry';

	let { dealer, target, close }: { dealer: Dealer; target: Pt; close: boolean } = $props();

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
			stack?.style.setProperty('transform', `translateY(${len - 6}px)`);
		})
	);
</script>

<div class="bait" class:still={quality.low} bind:this={el} aria-hidden="true">
	<div class="swing">
		<div class="rope" bind:this={rope}></div>
		<div class="stack" bind:this={stack}>
			{#each [50, 25, 50, 5] as d, i (i)}
				<span class="disc" style:--i={i}><TrayChip {d} size={34} /></span>
			{/each}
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
		pointer-events: none !important;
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
	.stack {
		position: absolute;
		left: -17px;
		top: 0;
		width: 34px;
	}
	.disc {
		position: absolute;
		left: 0;
		top: calc(var(--i) * -5px);
		display: block;
		height: 34px;
		transform: scaleY(0.62);
		filter: brightness(calc(0.72 + var(--i) * 0.093));
	}
</style>
