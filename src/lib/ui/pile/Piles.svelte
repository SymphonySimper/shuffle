<!--
	What lies on the felt in Pile-Up: the glow in the colour to match under
	the discard pile (the draw and discard piles themselves are drawn flat
	above the table, FlatPiles.svelte), the line round the felt that shows
	which way play goes, a pile-up's running total, and the cards a spin
	flipped. Placed in felt coordinates, inside table/Felt.
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { Color } from '#lib/rules/client.ts';
	import Face, { SWATCH } from './Face.svelte';
	import { DISCARD_AT, FLIPS_AT, PENDING_AT, TRACK, TRACK_LEN, trackAt } from './geometry';

	let {
		color,
		direction,
		pending,
		flips = null
	}: {
		color: Color | null;
		direction: 1 | -1;
		pending: number;
		/** the cards a spin just flipped */
		flips?: { cards: number[]; color: Color } | null;
	} = $props();

	const ring = $derived(color ? SWATCH[color] : '#f6ead2');
	/** arrowheads round the track, none at the top (the deck) or the bottom middle */
	const heads = Array.from({ length: 8 }, (_, k) => trackAt(((k + 0.5) / 8) * TRACK_LEN));
</script>

<svg class="track" width={TRACK.w} height={TRACK.h} style:color={ring} aria-hidden="true">
	{#each [9, 2.2] as width, i (i)}
		<rect
			class:halo={i === 0}
			x={TRACK.inset}
			y={TRACK.inset}
			width={TRACK.w - 2 * TRACK.inset}
			height={TRACK.h - 2 * TRACK.inset}
			rx={TRACK.w / 2 - TRACK.inset}
			fill="none"
			stroke="currentColor"
			stroke-width={width}
		/>
	{/each}
	{#each heads as h, i (i)}
		<g transform="translate({h.x} {h.y}) rotate({h.along})">
			<path
				class="head"
				class:back={direction < 0}
				class:calm={quality.low}
				d="M-6 -6.5L7 0L-6 6.5Q-3.5 0-6-6.5z"
				fill="currentColor"
			/>
		</g>
	{/each}
</svg>

<div
	class="glow"
	style:left="{DISCARD_AT[0]}px"
	style:top="{DISCARD_AT[1]}px"
	style:--glow={color ? SWATCH[color] : 'rgba(255, 255, 255, 0.5)'}
></div>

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
	.track {
		position: absolute;
		left: 0;
		top: 0;
		opacity: 0.7;
	}
	.halo {
		opacity: 0.16;
	}
	/* a turn back spins every arrowhead round */
	.head {
		transform-box: fill-box;
		transform-origin: center;
		transition: transform 0.6s cubic-bezier(0.3, 1.3, 0.5, 1);
	}
	.head.back {
		transform: rotate(180deg);
	}
	.head.calm {
		transition: none;
	}
	.glow {
		position: absolute;
		width: 240px;
		height: 240px;
		margin: -120px 0 0 -120px;
		border-radius: 50%;
		background: radial-gradient(circle, var(--glow), transparent 68%);
		opacity: 0.45;
		transition: opacity 0.5s ease;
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
