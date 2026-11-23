<!--
	A playing card. Face up when `card` is a number, face down when null.
	With `u`/`v` it is placed on the felt (inside the tilted plane); without,
	it fills its parent (used for your own two cards).
-->
<script lang="ts">
	import { rankOf, suitOf, type Card } from '#lib/rules/client.ts';

	let {
		card,
		w = 48,
		u,
		v,
		rot = 0,
		win = false,
		lose = false,
		enter
	}: {
		card: Card | null;
		w?: number;
		u?: number;
		v?: number;
		rot?: number;
		win?: boolean;
		lose?: boolean;
		/** Flip in when it appears, after this many ms (board cards). */
		enter?: number;
	} = $props();

	const SUIT = { c: '♣', d: '♦', h: '♥', s: '♠' } as const;
	const LABEL: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
	const rank = $derived(card === null ? '' : (LABEL[rankOf(card)] ?? String(rankOf(card))));
	const suit = $derived(card === null ? '' : SUIT[suitOf(card)]);
	const red = $derived(card !== null && (suitOf(card) === 'h' || suitOf(card) === 'd'));
	const placed = $derived(u !== undefined && v !== undefined);
</script>

<div
	class="card"
	class:placed
	class:face={card !== null}
	class:back={card === null}
	class:win
	class:lose
	class:enter={enter !== undefined && placed}
	style:--rot="{rot}deg"
	style:--delay="{enter ?? 0}ms"
	style:--w="{w}px"
	style:left={placed ? `${u}px` : undefined}
	style:top={placed ? `${v}px` : undefined}
	style:transform={placed ? `translate(-50%,-50%) rotate(${rot}deg)` : undefined}
	style:color={red ? '#d81f36' : '#1d1520'}
>
	{#if card !== null}
		<div class="idx"><b>{rank}</b><i>{suit}</i></div>
		<div class="pip">{suit}</div>
	{/if}
</div>

<style>
	.card {
		width: var(--w);
		height: calc(var(--w) * 1.4);
		border-radius: calc(var(--w) * 0.14);
		position: relative;
		pointer-events: none;
	}
	.placed {
		position: absolute;
	}
	.face {
		background: linear-gradient(170deg, #fffdf6, #f1e6d0);
		border: 1px solid #e2d3b4;
		box-shadow:
			0 1px 0 #b8a580,
			0 5px 9px rgba(0, 0, 0, 0.4);
	}
	.face::before {
		content: '';
		position: absolute;
		inset: 3px;
		border-radius: calc(var(--w) * 0.1);
		border: 1px solid rgba(120, 90, 40, 0.18);
	}
	.idx {
		position: absolute;
		left: calc(var(--w) * 0.1);
		top: calc(var(--w) * 0.06);
		text-align: center;
		line-height: 0.9;
	}
	.idx b {
		display: block;
		font: calc(var(--w) * 0.44) / 1 var(--font-chunky);
	}
	.idx i {
		display: block;
		font-style: normal;
		font-size: calc(var(--w) * 0.27);
		line-height: 1;
	}
	.pip {
		position: absolute;
		left: 50%;
		top: 58%;
		transform: translate(-50%, -50%);
		font-size: calc(var(--w) * 0.62);
		line-height: 1;
	}
	.back {
		background:
			radial-gradient(
				circle at 50% 50%,
				#ffcf4a 0 calc(var(--w) * 0.19),
				#1b2a6b calc(var(--w) * 0.2) calc(var(--w) * 0.25),
				#ffcf4a calc(var(--w) * 0.26) calc(var(--w) * 0.28),
				transparent calc(var(--w) * 0.29)
			),
			repeating-linear-gradient(45deg, rgba(255, 207, 74, 0.22) 0 1.5px, transparent 1.5px 7px),
			repeating-linear-gradient(-45deg, rgba(255, 207, 74, 0.22) 0 1.5px, transparent 1.5px 7px),
			linear-gradient(160deg, #2a3f9a, #16225a);
		border: calc(var(--w) * 0.06) solid #fff6e6;
		box-shadow:
			0 1px 0 #a8987a,
			0 5px 9px rgba(0, 0, 0, 0.4);
	}
	.back::after {
		content: 'S';
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -52%);
		font: calc(var(--w) * 0.27) / 1 var(--font-chunky);
		color: #1b2a6b;
	}
	.win {
		box-shadow:
			0 0 0 2px #ffd23a,
			0 0 16px 5px rgba(255, 205, 60, 0.8),
			0 5px 9px rgba(0, 0, 0, 0.4);
	}
	.enter {
		animation: flip-in 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.1) backwards;
		animation-delay: var(--delay);
	}
	@keyframes flip-in {
		from {
			transform: translate(-50%, -50%) rotate(var(--rot)) rotateY(90deg) scale(1.15);
			opacity: 0;
		}
		to {
			transform: translate(-50%, -50%) rotate(var(--rot));
			opacity: 1;
		}
	}
	.lose {
		filter: brightness(0.55) saturate(0.6);
	}
</style>
