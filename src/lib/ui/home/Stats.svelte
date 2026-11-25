<!-- Your record: chips won or lost overall (a pile that grows with them) and games played. -->
<script lang="ts">
	import TrayChip from '../kit/TrayChip.svelte';
	import { signed } from '../format';
	import PCard from '../table/PCard.svelte';

	let { net, played }: { net: number; played: number } = $props();

	const pile = $derived.by(() => {
		if (net >= 1000) return [5, 10, 25, 50];
		if (net >= 250) return [10, 25, 50];
		if (net > 0) return [25, 50];
		return [net < 0 ? 5 : 50];
	});
</script>

<div class="stats">
	<div class="stat">
		<span
			class="slide"
			class:down={net < 0}
			class:rich={net >= 1000}
			style:--n={pile.length}
			aria-hidden="true"
		>
			{#each pile as d, i (i)}
				<span class="sc" style:--i={i}><TrayChip {d} size={30} /></span>
			{/each}
			{#if net >= 1000}<span class="glint"></span>{/if}
		</span>
		<div>
			<b class:up={net > 0} class:down={net < 0}>
				{signed(net)}
			</b><small>
				{played === 0 ? 'chips won so far' : net < 0 ? 'chips down overall' : 'chips up overall'}
			</small>
		</div>
	</div>
	<div class="stat">
		<div class="mini-cards" aria-hidden="true">
			<PCard card={null} w={22} /><span class="tilted"><PCard card={null} w={22} /></span>
		</div>
		<div><b>{played}</b><small>games played</small></div>
	</div>
</div>

<style>
	.stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.slide {
		position: relative;
		flex: none;
		width: calc(30px + (var(--n) - 1) * 7px);
		height: calc(30px + (var(--n) - 1) * 3px);
	}
	.sc {
		position: absolute;
		left: calc(var(--i) * 7px);
		bottom: calc(var(--i) * 3px);
		display: grid;
		filter: drop-shadow(-2px 1px 1px rgba(0, 0, 0, 0.35));
		animation: fan-out 0.45s cubic-bezier(0.2, 1, 0.3, 1) 0.15s backwards;
	}
	.slide.down .sc {
		opacity: 0.55;
		filter: grayscale(0.5);
	}
	.glint {
		position: absolute;
		right: -6px;
		top: -8px;
		width: 15px;
		height: 15px;
		background: #ffe680;
		filter: drop-shadow(0 0 4px rgba(255, 220, 100, 0.9));
		clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
		animation: twinkle 2.4s ease-in-out 0.8s infinite;
	}
	@keyframes fan-out {
		from {
			transform: translate(calc(var(--i) * -7px), calc(var(--i) * 3px)) rotate(-20deg);
		}
	}
	.slide {
		animation: arrive 0.3s ease-out backwards;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateX(-10px);
		}
	}
	@keyframes twinkle {
		0%,
		55%,
		100% {
			opacity: 0.35;
			transform: scale(0.55) rotate(0deg);
		}
		72% {
			opacity: 1;
			transform: scale(1.15) rotate(45deg);
		}
	}
	.stat {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border-radius: 18px;
		background: rgba(24, 8, 30, 0.85);
	}
	.stat b {
		display: block;
		font: 26px/1 var(--font-chunky);
		color: #fff;
	}
	.stat b.up {
		color: #7fe6b0;
	}
	.stat b.down {
		color: #ff8a96;
	}
	.stat small {
		white-space: nowrap;
		font: 800 11px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
	}
	.mini-cards {
		display: flex;
	}
	.tilted {
		margin-left: -10px;
		transform: rotate(10deg);
	}
</style>
