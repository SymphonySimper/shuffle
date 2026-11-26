<!--
	What lies on the felt in Pile-Up: the arrows round the discard pile that
	show which way play goes (the draw and discard piles themselves are drawn
	flat above the table, FlatPiles.svelte), a pile-up's running total, and
	the cards a spin flipped.
	Placed in felt coordinates, inside table/Felt.
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { Color } from '#lib/rules/client.ts';
	import Face, { SWATCH } from './Face.svelte';
	import { TH, TW } from '../table/geometry';
	import { COMPASS_R, DISCARD_AT, FLIPS_AT, PENDING_AT } from './geometry';

	let {
		direction,
		pending,
		flips = null
	}: {
		direction: 1 | -1;
		pending: number;
		/** the cards a spin just flipped */
		flips?: { cards: number[]; color: Color } | null;
	} = $props();

	/** two arcs round the discard pile, each with its head on, turning clockwise */
	const arrows = [200, 20].map((from) => {
		const [cx, cy] = DISCARD_AT;
		const at = (deg: number) => {
			const a = (deg * Math.PI) / 180;
			return [cx + COMPASS_R * Math.cos(a), cy + COMPASS_R * Math.sin(a)];
		};
		const [x1, y1] = at(from);
		const [x2, y2] = at(from + 120);
		const [hx, hy] = at(from + 123);
		return {
			arc: `M${x1} ${y1}A${COMPASS_R} ${COMPASS_R} 0 0 1 ${x2} ${y2}`,
			head: `translate(${hx} ${hy}) rotate(${from + 214})`
		};
	});
</script>

<svg class="compass" width={TW} height={TH} aria-hidden="true">
	<g
		class="turn"
		class:back={direction < 0}
		class:calm={quality.low}
		style:transform-origin="{DISCARD_AT[0]}px {DISCARD_AT[1]}px"
	>
		{#each arrows as a, i (i)}
			<path d={a.arc} fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" />
			<path
				d="M-8 -14L12 0L-8 14z"
				transform={a.head}
				fill="#fff"
				stroke="#fff"
				stroke-width="3"
				stroke-linejoin="round"
			/>
		{/each}
	</g>
</svg>

{#if flips}
	{@const n = flips.cards.length}
	{@const step = Math.min(30, 240 / Math.max(1, n))}
	{#each flips.cards as c, i (c)}
		{@const hit = i === n - 1 && c !== undefined}
		<div
			class="placed flip"
			class:hit
			style:left="{FLIPS_AT[0] + (i - (n - 1) / 2) * step}px"
			style:top="{FLIPS_AT[1]}px"
			style:transform="translate(-50%, -50%) rotate({i % 2 ? 4 : -4}deg)"
			style:--glow={SWATCH[flips.color]}
		>
			<Face card={c} w={40} />
		</div>
	{/each}
{/if}

{#if pending > 0}
	{#key pending}
		<div class="pending" style:left="{PENDING_AT[0]}px" style:top="{PENDING_AT[1]}px">
			+{pending}
		</div>
	{/key}
{/if}

<style>
	.compass {
		position: absolute;
		left: 0;
		top: 0;
		opacity: 0.28;
	}
	/* a turn back flips the arrows over */
	.turn {
		transition: transform 0.6s cubic-bezier(0.3, 1.3, 0.5, 1);
	}
	.turn.back {
		transform: scaleX(-1);
	}
	.turn.calm {
		transition: none;
	}
	.placed {
		position: absolute;
	}
	.flip {
		opacity: 0.85;
	}
	.flip.hit {
		opacity: 1;
		border-radius: 7px;
		box-shadow: 0 0 0 3px var(--glow);
	}
	.pending {
		position: absolute;
		transform: translate(-50%, -50%);
		font: 58px/1 var(--font-chunky);
		letter-spacing: 2px;
		color: #ff7a5a;
		text-shadow:
			0 0 22px rgba(255, 80, 60, 0.8),
			0 3px 0 #7d1020;
	}
</style>
